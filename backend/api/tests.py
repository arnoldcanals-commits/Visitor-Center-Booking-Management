import json
from datetime import timedelta

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from api.audit import audit_actor
from api.serializers.user_serializers import RegisterSerializer
from api.models import (
    Activity,
    Article,
    AuditLog,
    Booking,
    BookingGuest,
    Guest,
    Report,
    TourEvent,
    TourPackage,
    TourPackageImage,
    User,
)
from api.tasks import reject_pending_bookings_after_start
from billing.models import Bill


class EmailNormalizationTests(TestCase):
    def test_create_user_stores_lowercase_email(self):
        user = User.objects.create_user(
            email="Visitor.Name@Example.COM",
            username="visitor-name",
            password="visitor-center-Test-91!",
        )

        self.assertEqual(user.email, "visitor.name@example.com")

    def test_registration_rejects_case_insensitive_duplicate_email(self):
        User.objects.create_user(
            email="visitor@example.com",
            username="existing-visitor",
            password="visitor-center-Test-91!",
        )
        serializer = RegisterSerializer(data={
            "username": "duplicate-visitor",
            "email": "VISITOR@EXAMPLE.COM",
            "password": "another-strong-Test-92!",
            "password2": "another-strong-Test-92!",
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("email", serializer.errors)


class PublicArticleTests(TestCase):
    def setUp(self):
        self.published = Article.objects.create(
            title="A published story",
            summary="A short visitor-facing summary.",
            is_active=True,
        )
        self.draft = Article.objects.create(
            title="A draft story",
            summary="This story is not public.",
        )
        self.client = APIClient()

    def test_public_listing_only_returns_published_articles(self):
        response = self.client.get(reverse("article-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.published.id])

    def test_draft_article_cannot_be_read_by_slug(self):
        response = self.client.get(
            reverse("article-detail", kwargs={"slug": self.draft.slug})
        )

        self.assertEqual(response.status_code, 404)

    def test_admin_can_create_article_with_tiptap_json_from_multipart(self):
        admin = User.objects.create_user(
            email="article-admin@example.com",
            username="article-admin",
            password="test-password",
        )
        admin.is_staff = True
        admin.save(update_fields=["is_staff"])
        self.client.force_authenticate(user=admin)
        content = {
            "type": "doc",
            "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Hello"}]}],
        }

        response = self.client.post(
            reverse("admin-article-list"),
            {
                "title": "Multipart article",
                "summary": "A test article.",
                "content": json.dumps(content),
                "is_active": "true",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["content"], content)


class BookingGuestActivityAssignmentTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="activity-booking@example.com",
            username="activity-booking",
            password="test-password",
        )
        self.package = TourPackage.objects.create(
            name="Activity package",
            digest="A short tour",
            description="A tour with optional activities",
            base_price="100.00",
        )
        self.activities = [
            Activity.objects.create(
                package=self.package,
                name=name,
                extra_price="15.00",
            )
            for name in ("Kayaking", "Snorkeling")
        ]
        self.guests = [
            Guest.objects.create(
                owner=self.user,
                full_name=name,
                age=25,
                gender="other",
            )
            for name in ("Guest One", "Guest Two")
        ]
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def booking_payload(self, guest_activities):
        check_in = timezone.now() + timedelta(days=3)
        return {
            "package": self.package.id,
            "check_in": check_in,
            "check_out": check_in + timedelta(days=1),
            "payment_method": "GCash",
            "activity_ids": [activity.id for activity in self.activities],
            "guests": [
                {"guest": guest.id, "activities": activity_ids}
                for guest, activity_ids in zip(self.guests, guest_activities)
            ],
        }

    def test_booking_persists_selected_activities_for_each_guest(self):
        response = self.client.post(
            reverse("booking-create"),
            self.booking_payload([[self.activities[0].id], [self.activities[1].id]]),
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        booking = Booking.objects.get(pk=response.data["id"])
        self.assertEqual(booking.payment_method, "GCash")
        self.assertEqual(
            set(
                booking.booking_guests.get(guest=self.guests[0]).activities.values_list(
                    "id", flat=True
                )
            ),
            {self.activities[0].id},
        )
        self.assertEqual(
            set(
                booking.booking_guests.get(guest=self.guests[1]).activities.values_list(
                    "id", flat=True
                )
            ),
            {self.activities[1].id},
        )
        response_guest_activities = {
            entry["guest"]["id"]: set(entry["activities"])
            for entry in response.data["booking_guests"]
        }
        self.assertEqual(response_guest_activities[self.guests[0].id], {self.activities[0].id})
        self.assertEqual(response_guest_activities[self.guests[1].id], {self.activities[1].id})

    def test_guest_cannot_be_assigned_an_activity_not_selected_for_booking(self):
        payload = self.booking_payload([[self.activities[0].id], []])
        payload["activity_ids"] = [self.activities[1].id]

        response = self.client.post(reverse("booking-create"), payload, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("guests", response.data)


class AdminReportSaveTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            email="report-admin@example.com",
            username="report-admin",
            password="test-password",
        )
        self.admin.is_staff = True
        self.admin.save(update_fields=["is_staff"])
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_admin_can_save_each_report_type_without_an_uploaded_file(self):
        snapshot = {
            "filters": {"period": "2026-11"},
            "rows": [{"value": 12}],
        }

        for report_type in ("financial", "station", "travel", "affiliate"):
            with self.subTest(report_type=report_type):
                response = self.client.post(
                    reverse("admin-report-list"),
                    {
                        "title": f"{report_type.title()} report",
                        "report_type": report_type,
                        "data_snapshot": snapshot,
                    },
                    format="json",
                )

                self.assertEqual(response.status_code, 201, response.data)
                self.assertEqual(response.data["report_type"], report_type)
                self.assertEqual(response.data["data_snapshot"], snapshot)
                self.assertEqual(response.data["created_by"], self.admin.id)

        self.assertEqual(Report.objects.filter(created_by=self.admin).count(), 4)


class AdminBookingGuestsTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            email="booking-admin@example.com",
            username="booking-admin",
            password="test-password",
        )
        self.admin.is_staff = True
        self.admin.save(update_fields=["is_staff"])
        self.visitor = User.objects.create_user(
            email="booking-visitor@example.com",
            username="booking-visitor",
            password="test-password",
        )
        self.package = TourPackage.objects.create(
            name="Guest test tour",
            digest="Short description",
            description="Test package description",
            base_price=100,
        )
        self.booking = Booking.objects.create(
            tourist=self.visitor,
            package=self.package,
        )
        self.guest = Guest.objects.create(
            owner=self.visitor,
            full_name="Original Guest",
            age=25,
            gender="female",
        )
        BookingGuest.objects.create(booking=self.booking, guest=self.guest)
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_admin_can_edit_and_add_guests_to_booking(self):
        response = self.client.patch(
            reverse("admin-booking-guests", kwargs={"pk": self.booking.id}),
            {
                "guests": [
                    {
                        "id": self.guest.id,
                        "full_name": "Updated Guest",
                        "age": 26,
                        "gender": "female",
                        "id_number": "ID-123",
                        "local": True,
                    },
                    {
                        "full_name": "New Guest",
                        "age": 31,
                        "gender": "male",
                        "id_number": "",
                        "local": False,
                    },
                ]
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.guest.refresh_from_db()
        self.assertEqual(self.guest.full_name, "Updated Guest")
        self.assertEqual(self.guest.id_number, "ID-123")
        self.assertEqual(self.booking.booking_guests.count(), 2)
        self.assertTrue(
            self.booking.booking_guests.filter(guest__full_name="New Guest").exists()
        )

    def test_guest_payload_is_required_before_booking_links_are_changed(self):
        response = self.client.patch(
            reverse("admin-booking-guests", kwargs={"pk": self.booking.id}),
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.booking.booking_guests.count(), 1)


class BookingAuditTests(TestCase):
    def setUp(self):
        self.actor = User.objects.create_user(
            email="auditor@example.com",
            username="auditor",
            password="test-password",
        )
        self.booking = Booking.objects.create(
            tourist=self.actor,
            check_in=timezone.now() + timedelta(days=1),
        )

    def audit_entries(self):
        content_type = ContentType.objects.get_for_model(Booking)
        return AuditLog.objects.filter(
            content_type=content_type,
            object_id=str(self.booking.pk),
        )

    def test_status_change_records_actor_and_before_after_values(self):
        with audit_actor(self.actor):
            self.booking.status = "approved"
            self.booking.save(update_fields=["status"])

        entry = self.audit_entries().get(action="status_changed")
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(entry.changes["actor"], self.actor.username)
        self.assertEqual(
            entry.changes["status"],
            {"from": "pending", "to": "approved"},
        )

    def test_jwt_authenticated_api_request_records_the_real_actor(self):
        package = TourPackage.objects.create(
            name="Audit test package",
            digest="Short description",
            description="Package description",
            base_price=100,
        )
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(self.actor)}"
        )

        response = client.post(
            reverse("booking-create"),
            {"package": package.pk, "guests": []},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        booking_id = response.data["id"]
        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Booking),
            object_id=str(booking_id),
            action="created",
        )
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(entry.changes["actor"], self.actor.username)

    def test_many_to_many_changes_record_actor_and_relation(self):
        package = TourPackage.objects.create(
            name="Activity package",
            digest="Short description",
            description="Package description",
            base_price=100,
        )
        activity = Activity.objects.create(
            package=package,
            name="Guided walk",
        )
        booking = Booking.objects.create(
            tourist=self.actor,
            package=package,
            check_in=timezone.now() + timedelta(days=1),
        )

        with audit_actor(self.actor):
            booking.selected_activities.add(activity)

        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Booking),
            object_id=str(booking.pk),
            action="relation_added",
        )
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(
            entry.changes["selected_activities"],
            {"operation": "added", "ids": [activity.pk]},
        )
        self.assertEqual(entry.changes["actor"], self.actor.username)

    def test_event_guide_assignment_propagation_is_audited(self):
        package = TourPackage.objects.create(
            name="Event package",
            digest="Short description",
            description="Package description",
            base_price=100,
        )
        event = TourEvent.objects.create(package=package)
        booking = Booking.objects.create(
            tourist=self.actor,
            package=package,
            event=event,
            check_in=timezone.now() + timedelta(days=1),
        )
        guide = User.objects.create_user(
            email="guide@example.com",
            username="guide",
            password="test-password",
            role="tour_guide",
        )

        with audit_actor(self.actor):
            event.assigned_guide = guide
            event.save(update_fields=["assigned_guide"])

        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Booking),
            object_id=str(booking.pk),
            action="updated",
        )
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(
            entry.changes["assigned_guide"],
            {"from": None, "to": guide.pk},
        )

    def test_changing_main_package_image_audits_both_images(self):
        package = TourPackage.objects.create(
            name="Image package",
            digest="Short description",
            description="Package description",
            base_price=100,
        )
        old_main = TourPackageImage.objects.create(package=package, is_main=True)
        new_main = TourPackageImage.objects.create(package=package, is_main=False)

        with audit_actor(self.actor):
            new_main.is_main = True
            new_main.save(update_fields=["is_main"])

        old_main.refresh_from_db()
        self.assertFalse(old_main.is_main)
        old_entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(TourPackageImage),
            object_id=str(old_main.pk),
            action="updated",
        )
        new_entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(TourPackageImage),
            object_id=str(new_main.pk),
            action="updated",
        )
        self.assertEqual(old_entry.changes["is_main"], {"from": True, "to": False})
        self.assertEqual(new_entry.changes["is_main"], {"from": False, "to": True})
        self.assertEqual(old_entry.user, self.actor)
        self.assertEqual(new_entry.user, self.actor)

    def test_unchanged_save_does_not_create_a_duplicate_entry(self):
        before = self.audit_entries().count()
        with audit_actor(self.actor):
            self.booking.save()
        self.assertEqual(self.audit_entries().count(), before)

    def test_soft_delete_is_recorded_as_deleted(self):
        self.booking.delete()
        entry = self.audit_entries().get(action="deleted")
        self.assertFalse(entry.changes["is_active"]["to"])

    def test_bill_issue_is_audited_with_the_actor(self):
        bill = Bill.objects.create(booking=self.booking)
        with audit_actor(self.actor):
            bill.status = "issued"
            bill.save()

        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Bill),
            object_id=str(bill.pk),
            action="issued",
        )
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(entry.changes["actor"], self.actor.username)
        self.assertEqual(
            entry.changes["status"],
            {"from": "draft", "to": "issued"},
        )

    def test_bill_recalculation_is_audited(self):
        bill = Bill.objects.create(booking=self.booking, total_amount=50)

        with audit_actor(self.actor):
            bill.recalculate_total()

        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Bill),
            object_id=str(bill.pk),
            action="updated",
        )
        self.assertEqual(entry.user, self.actor)
        self.assertEqual(
            entry.changes["total_amount"],
            {"from": "50.00", "to": "0.00"},
        )


class BookingExpiryTaskTests(TestCase):
    def setUp(self):
        self.tourist = User.objects.create_user(
            email="tourist@example.com",
            username="tourist",
            password="test-password",
        )

    def test_rejects_pending_bookings_past_start_and_is_idempotent(self):
        booking = Booking.objects.create(
            tourist=self.tourist,
            check_in=timezone.now() + timedelta(days=1),
        )
        Booking.objects.filter(pk=booking.pk).update(
            check_in=timezone.now() - timedelta(minutes=1)
        )

        self.assertEqual(reject_pending_bookings_after_start(), 1)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "rejected")
        self.assertEqual(reject_pending_bookings_after_start(), 0)

        entry = AuditLog.objects.get(
            content_type=ContentType.objects.get_for_model(Booking),
            object_id=str(booking.pk),
            action="status_changed",
        )
        self.assertEqual(entry.changes["status"]["to"], "rejected")

    def test_keeps_future_pending_bookings(self):
        booking = Booking.objects.create(
            tourist=self.tourist,
            check_in=timezone.now() + timedelta(days=1),
        )

        self.assertEqual(reject_pending_bookings_after_start(), 0)
        booking.refresh_from_db()
        self.assertEqual(booking.status, "pending")

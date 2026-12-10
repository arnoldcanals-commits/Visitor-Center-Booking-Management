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
    AffiliateAssignment,
    AffiliateMessage,
    Booking,
    BookingGuest,
    EmployeeAttendance,
    EmployeeQRCode,
    Guest,
    Notification,
    Report,
    TourEvent,
    TourPackage,
    TourPackageImage,
    User,
)
from api.tasks import reject_pending_bookings_after_start
from billing.models import Affiliate, Bill
from permit.models import Permit as BookingPermit, PermitTemplate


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

    def test_public_registration_cannot_create_an_employee_role(self):
        serializer = RegisterSerializer(data={
            "username": "untrusted-affiliate",
            "email": "untrusted-affiliate@example.com",
            "password": "another-strong-Test-92!",
            "password2": "another-strong-Test-92!",
            "role": "affiliate",
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("role", serializer.errors)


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


class AdminPackageConfigurationTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            email="package-admin@example.com",
            username="package-admin",
            password="test-password",
            is_staff=True,
        )
        self.package = TourPackage.objects.create(
            name="Configurable package",
            digest="Package configuration test",
            description="A package for admin configuration tests",
            base_price="100.00",
        )
        self.template = PermitTemplate.objects.create(
            name="Standard permit",
            file="permit_templates/standard.docx",
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_multipart_update_applies_permit_requirement_and_template_selection(self):
        url = reverse("admin-tour-package-detail", kwargs={"pk": self.package.id})

        response = self.client.patch(
            url,
            {
                "requires_permit": "true",
                "permit_templates": json.dumps([self.template.id]),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.package.refresh_from_db()
        self.assertTrue(self.package.requires_permit)
        self.assertEqual(
            list(self.package.permit_templates.values_list("id", flat=True)),
            [self.template.id],
        )

        response = self.client.patch(
            url,
            {
                "requires_permit": "false",
                "permit_templates": "[]",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.package.refresh_from_db()
        self.assertFalse(self.package.requires_permit)
        self.assertFalse(self.package.permit_templates.exists())


class BookingRequirementsAndMessagesTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="workflow-visitor@example.com",
            username="workflow-visitor",
            password="test-password",
        )
        self.admin = User.objects.create_user(
            email="workflow-admin@example.com",
            username="workflow-admin",
            password="test-password",
            role="admin",
            is_staff=True,
        )
        self.package = TourPackage.objects.create(
            name="Workflow package",
            digest="A workflow test",
            description="A package for booking workflow tests",
            base_price="100.00",
        )
        self.guest = Guest.objects.create(
            owner=self.user,
            full_name="Workflow Guest",
            age=30,
            gender="other",
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def booking_payload(self, start_days=5, end_days=6):
        check_in = timezone.now() + timedelta(days=start_days)
        return {
            "package": self.package.id,
            "check_in": check_in,
            "check_out": timezone.now() + timedelta(days=end_days),
            "guests": [{"guest": self.guest.id}],
        }

    def create_booking(self, start_days=5, end_days=6):
        return self.client.post(
            reverse("booking-create"),
            self.booking_payload(start_days, end_days),
            format="json",
        )

    def test_booking_creates_a_linked_permit_request_for_each_selected_template(self):
        self.package.requires_permit = True
        self.package.save(update_fields=["requires_permit"])
        templates = [
            PermitTemplate.objects.create(
                name=f"Template {index}",
                file=f"permit_templates/test-{index}.docx",
            )
            for index in (1, 2)
        ]
        self.package.permit_templates.set(templates)

        response = self.create_booking()

        self.assertEqual(response.status_code, 201, response.data)
        permits = BookingPermit.objects.filter(booking_id=response.data["id"])
        self.assertEqual(permits.count(), 2)
        self.assertEqual(
            set(permits.values_list("template_id", flat=True)),
            {template.id for template in templates},
        )
        self.assertEqual(
            set(permits.first().guests.values_list("id", flat=True)),
            {self.guest.id},
        )

    def test_overlapping_active_guest_booking_is_rejected_but_non_overlapping_is_allowed(self):
        self.assertEqual(self.create_booking(5, 6).status_code, 201)

        overlapping = self.create_booking(5, 7)
        non_overlapping = self.create_booking(8, 9)

        self.assertEqual(overlapping.status_code, 400)
        self.assertIn("already has", str(overlapping.data))
        self.assertEqual(non_overlapping.status_code, 201, non_overlapping.data)

    def test_admin_cannot_approve_permit_required_booking_without_a_request(self):
        booking_response = self.create_booking()
        self.assertEqual(booking_response.status_code, 201, booking_response.data)
        self.package.requires_permit = True
        self.package.save(update_fields=["requires_permit"])
        self.client.force_authenticate(user=self.admin)

        response = self.client.patch(
            reverse("admin-booking-detail", kwargs={"pk": booking_response.data["id"]}),
            {"status": "approved"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("permit request is required", str(response.data).lower())

    def test_admin_cannot_approve_tour_guide_package_without_assigned_guide(self):
        booking_response = self.create_booking()
        self.assertEqual(booking_response.status_code, 201, booking_response.data)
        self.package.requires_tour_guide = True
        self.package.save(update_fields=["requires_tour_guide"])
        self.client.force_authenticate(user=self.admin)

        response = self.client.patch(
            reverse("admin-booking-detail", kwargs={"pk": booking_response.data["id"]}),
            {"status": "approved"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("tour guide", str(response.data).lower())

    def test_admin_can_offer_dates_and_visitor_can_select_one(self):
        booking_response = self.create_booking()
        self.assertEqual(booking_response.status_code, 201, booking_response.data)
        booking_id = booking_response.data["id"]
        self.client.force_authenticate(user=self.admin)

        proposal = self.client.post(
            reverse("booking-messages"),
            {
                "booking": booking_id,
                "message": "These dates are unavailable. Please choose another date.",
                "date_options": ["2030-04-10", "2030-04-11"],
            },
            format="json",
        )
        self.assertEqual(proposal.status_code, 201, proposal.data)
        self.assertFalse(proposal.data["guest_replies_enabled"])

        self.client.force_authenticate(user=self.user)
        setting_url = reverse(
            "booking-message-reply-settings",
            kwargs={"booking_id": booking_id},
        )
        unauthorized_setting_change = self.client.patch(
            setting_url,
            {"guest_replies_enabled": True},
            format="json",
        )
        self.assertEqual(unauthorized_setting_change.status_code, 403)

        blocked_reply = self.client.post(
            reverse("booking-messages"),
            {
                "booking": booking_id,
                "reply_to": proposal.data["id"],
                "message": "I choose this date.",
            },
            format="json",
        )
        self.assertEqual(blocked_reply.status_code, 400)
        self.assertIn("cannot reply", str(blocked_reply.data).lower())

        self.client.force_authenticate(user=self.admin)
        setting_change = self.client.patch(
            setting_url,
            {"guest_replies_enabled": True},
            format="json",
        )
        self.assertEqual(setting_change.status_code, 200, setting_change.data)

        self.client.force_authenticate(user=self.user)
        reply = self.client.post(
            reverse("booking-messages"),
            {
                "booking": booking_id,
                "reply_to": proposal.data["id"],
                "selected_date": "2030-04-11",
                "message": "I choose this date.",
            },
            format="json",
        )

        self.assertEqual(reply.status_code, 201, reply.data)
        self.assertEqual(reply.data["selected_date"], "2030-04-11")
        notification = Notification.objects.get(
            user=self.admin,
            notification_type="message",
            related_booking_id=booking_id,
        )
        self.assertEqual(notification.title, "New client reply")

    def test_tour_guide_cannot_be_assigned_to_overlapping_event_dates(self):
        guide = User.objects.create_user(
            email="workflow-guide@example.com",
            username="workflow-guide",
            password="test-password",
            role="tour_guide",
            status="available",
        )
        start = (timezone.localdate() + timedelta(days=10)).isoformat()
        end = (timezone.localdate() + timedelta(days=12)).isoformat()
        self.client.force_authenticate(user=self.admin)

        first = self.client.post(
            reverse("admin-events"),
            {
                "package": self.package.id,
                "start_date": start,
                "end_date": end,
                "assigned_guide": guide.id,
                "is_active": False,
            },
            format="json",
        )
        conflicting = self.client.post(
            reverse("admin-events"),
            {
                "package": self.package.id,
                "start_date": end,
                "end_date": (timezone.localdate() + timedelta(days=13)).isoformat(),
                "assigned_guide": guide.id,
                "is_active": False,
            },
            format="json",
        )

        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(conflicting.status_code, 400)
        self.assertIn("overlapping dates", str(conflicting.data).lower())

    def test_guide_status_tracks_active_event_dates(self):
        guide = User.objects.create_user(
            email="active-event-guide@example.com",
            username="active-event-guide",
            password="test-password",
            role="tour_guide",
            status="available",
        )
        today = timezone.localdate()
        event = TourEvent.objects.create(
            package=self.package,
            start_date=today,
            end_date=today,
            assigned_guide=guide,
        )
        guide.refresh_from_db()
        self.assertEqual(guide.status, "busy")

        event.start_date = today - timedelta(days=2)
        event.end_date = today - timedelta(days=1)
        event.save()

        guide.refresh_from_db()
        self.assertEqual(guide.status, "available")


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


class AffiliateAttendanceAndMessagingTests(TestCase):
    def setUp(self):
        self.affiliate = Affiliate.objects.create(name="North Affiliate")
        self.other_affiliate = Affiliate.objects.create(name="South Affiliate")
        self.admin = User.objects.create_user(
            email="affiliate-admin@example.com",
            username="affiliate-admin",
            password="test-password",
            role="admin",
            is_staff=True,
        )
        self.affiliate_user = User.objects.create_user(
            email="affiliate-login@example.com",
            username="affiliate-login",
            password="test-password",
            role="affiliate",
            affiliate=self.affiliate,
        )
        self.station_staff = User.objects.create_user(
            email="affiliate-station@example.com",
            username="affiliate-station",
            password="test-password",
            role="station_staff",
            affiliate=self.affiliate,
        )
        self.employee = User.objects.create_user(
            email="affiliate-employee@example.com",
            username="affiliate-employee",
            password="test-password",
            role="staff",
            affiliate=self.affiliate,
        )
        self.unassigned_employee = User.objects.create_user(
            email="affiliate-unassigned@example.com",
            username="affiliate-unassigned",
            password="test-password",
            role="driver",
            affiliate=self.affiliate,
        )
        self.other_employee = User.objects.create_user(
            email="other-affiliate-employee@example.com",
            username="other-affiliate-employee",
            password="test-password",
            role="staff",
            affiliate=self.other_affiliate,
        )
        self.assignment = AffiliateAssignment.objects.create(
            affiliate=self.affiliate,
            name="North team",
        )
        self.assignment.employees.add(self.employee)
        self.assignment.station_staff.add(self.station_staff)
        self.employee_qr = EmployeeQRCode.objects.create(employee=self.employee)
        self.unassigned_qr = EmployeeQRCode.objects.create(employee=self.unassigned_employee)
        self.other_qr = EmployeeQRCode.objects.create(employee=self.other_employee)
        self.client = APIClient()

    def test_affiliate_can_login_via_staff_token_endpoint(self):
        response = self.client.post(
            reverse("staff-token"),
            {"email": self.affiliate_user.email, "password": "test-password"},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["role"], "affiliate")

    def test_admin_can_create_only_affiliate_scoped_assignments(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(
            reverse("admin-affiliate-assignments"),
            {
                "name": "Weekend staff",
                "affiliate": self.affiliate.id,
                "employees": [self.employee.id],
                "station_staff": [self.station_staff.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        assignment = AffiliateAssignment.objects.get(pk=response.data["id"])
        self.assertEqual(list(assignment.employees.values_list("id", flat=True)), [self.employee.id])

        invalid = self.client.post(
            reverse("admin-affiliate-assignments"),
            {
                "name": "Invalid team",
                "affiliate": self.affiliate.id,
                "employees": [self.other_employee.id],
                "station_staff": [self.station_staff.id],
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertIn("employees", invalid.data)

    def test_admin_can_create_unaffiliated_users_and_affiliate_accounts_create_records(self):
        self.client.force_authenticate(user=self.admin)
        unaffiliated_staff = self.client.post(
            reverse("admin-user-list"),
            {
                "username": "independent-staff",
                "email": "independent-staff@example.com",
                "password": "Affi!2026StrongPassword#",
                "role": "staff",
                "affiliate": None,
            },
            format="json",
        )
        self.assertEqual(unaffiliated_staff.status_code, 201, unaffiliated_staff.data)
        self.assertIsNone(unaffiliated_staff.data["affiliate"])

        affiliate_account = self.client.post(
            reverse("admin-user-list"),
            {
                "username": "new-affiliate-login",
                "first_name": "New",
                "last_name": "Partner",
                "email": "new-affiliate-login@example.com",
                "password": "Affi!2026StrongPassword#",
                "role": "affiliate",
                "affiliate": None,
            },
            format="json",
        )
        self.assertEqual(affiliate_account.status_code, 201, affiliate_account.data)
        created_account = User.objects.get(pk=affiliate_account.data["id"])
        self.assertEqual(created_account.affiliate.name, "New Partner")
        self.assertEqual(created_account.affiliate.email, created_account.email)

    def test_employee_qr_is_available_to_employee_roles_only(self):
        self.client.force_authenticate(user=self.employee)
        response = self.client.get(reverse("employee-attendance-qr"))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["qr_data_uri"].startswith("data:image/svg+xml;base64,"))

        self.client.force_authenticate(user=self.admin)
        forbidden = self.client.get(reverse("employee-attendance-qr"))
        self.assertEqual(forbidden.status_code, 403)

    def test_station_staff_can_check_in_and_out_only_assigned_employees(self):
        self.client.force_authenticate(user=self.station_staff)

        check_in = self.client.post(
            reverse("station-employee-attendance-scan"),
            {
                "assignment": self.assignment.id,
                "code": self.employee_qr.code,
                "action": "in",
            },
            format="json",
        )
        self.assertEqual(check_in.status_code, 200, check_in.data)
        self.assertIsNone(check_in.data["checked_out_at"])

        duplicate_check_in = self.client.post(
            reverse("station-employee-attendance-scan"),
            {
                "assignment": self.assignment.id,
                "code": self.employee_qr.code,
                "action": "in",
            },
            format="json",
        )
        self.assertEqual(duplicate_check_in.status_code, 400)

        unassigned = self.client.post(
            reverse("station-employee-attendance-scan"),
            {
                "assignment": self.assignment.id,
                "code": self.unassigned_qr.code,
                "action": "in",
            },
            format="json",
        )
        self.assertEqual(unassigned.status_code, 403)

        other_affiliate = self.client.post(
            reverse("station-employee-attendance-scan"),
            {
                "assignment": self.assignment.id,
                "code": self.other_qr.code,
                "action": "in",
            },
            format="json",
        )
        self.assertEqual(other_affiliate.status_code, 400)

        check_out = self.client.post(
            reverse("station-employee-attendance-scan"),
            {
                "assignment": self.assignment.id,
                "code": self.employee_qr.code,
                "action": "out",
            },
            format="json",
        )
        self.assertEqual(check_out.status_code, 200, check_out.data)
        self.assertIsNotNone(check_out.data["checked_out_at"])
        self.assertEqual(EmployeeAttendance.objects.count(), 1)

    def test_attendance_is_affiliate_scoped_and_hidden_from_admin(self):
        record = EmployeeAttendance.objects.create(
            assignment=self.assignment,
            employee=self.employee,
            checked_in_by=self.station_staff,
        )
        self.client.force_authenticate(user=self.affiliate_user)
        response = self.client.get(reverse("affiliate-attendance"))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([row["id"] for row in response.data], [record.id])

        self.client.force_authenticate(user=self.admin)
        forbidden = self.client.get(reverse("affiliate-attendance"))
        self.assertEqual(forbidden.status_code, 403)

    def test_affiliate_cannot_access_broad_staff_or_billing_data(self):
        self.client.force_authenticate(user=self.affiliate_user)
        staff_data = self.client.get(reverse("staff-all-data"))
        bill_items = self.client.get("/api/bill-items/")

        self.assertEqual(staff_data.status_code, 403)
        self.assertEqual(bill_items.status_code, 403)

    def test_messages_are_limited_to_affiliate_contacts_and_notify_recipients(self):
        self.client.force_authenticate(user=self.affiliate_user)
        response = self.client.post(
            reverse("affiliate-messages"),
            {"recipient": self.employee.id, "message": "Please review today's roster."},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(
            AffiliateMessage.objects.filter(
                sender=self.affiliate_user,
                recipient=self.employee,
            ).exists()
        )
        notification = Notification.objects.get(
            user=self.employee,
            notification_type="message",
            title="New affiliate message",
        )
        self.assertIn("/staff/messages/", notification.target_url)
        self.client.force_authenticate(user=self.employee)
        marked_read = self.client.post(
            reverse("affiliate-message-read", kwargs={"pk": response.data["id"]}),
            format="json",
        )
        self.assertEqual(marked_read.status_code, 200, marked_read.data)
        notification.refresh_from_db()
        self.assertTrue(notification.is_read)

        self.client.force_authenticate(user=self.affiliate_user)
        forbidden = self.client.post(
            reverse("affiliate-messages"),
            {"recipient": self.other_employee.id, "message": "Hi"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, 403)

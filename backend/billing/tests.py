from decimal import Decimal
import tempfile
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from api.models import Activity, Booking, BookingGuest, Guest, SiteConfiguration, TourPackage
from billing.models import (
    Affiliate,
    Bill,
    BillItem,
    FeeType,
    PackageBillItem,
    PaymentMethod,
)
from billing.serializers.admin import AdminBillItemSerializer, AdminBillSerializer
from billing.services.bill_workflow import sync_booking_bill_items
from billing.services.bill_pdf import generate_bill_pdf
from billing.services.package_digest import package_digest


class BookingActivityBillItemTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="billing-test@example.com",
            password="test-password",
            username="billing-test",
        )
        self.package = TourPackage.objects.create(
            name="Island Tour",
            digest="A guided tour",
            description="A guided island tour",
            base_price="100.00",
        )
        self.booking = Booking.objects.create(
            tourist=self.user,
            package=self.package,
        )
        self.guests = [
            BookingGuest.objects.create(
                booking=self.booking,
                guest=Guest.objects.create(full_name=name, age=25, gender="other"),
            )
            for name in ("Guest One", "Guest Two")
        ]
        self.activities = [
            Activity.objects.create(
                package=self.package,
                name=name,
                extra_price=price,
            )
            for name, price in (("Kayaking", "15.00"), ("Snorkeling", "20.00"))
        ]
        self.booking.selected_activities.set(self.activities)
        for booking_guest in self.guests:
            booking_guest.activities.set(self.activities)
        self.bill = self.booking.bill

    def test_selected_activities_create_idempotent_items_for_each_guest(self):
        sync_booking_bill_items(self.bill)
        sync_booking_bill_items(self.bill)

        items = BillItem.objects.filter(bill=self.bill, item_type="activity")
        self.assertEqual(items.count(), 4)
        self.assertEqual(
            set(items.values_list("booking_guest_id", flat=True)),
            {guest.id for guest in self.guests},
        )
        self.assertEqual(
            set(items.values_list("description", flat=True)),
            {"Kayaking", "Snorkeling"},
        )
        self.assertEqual(
            sum(item.final_amount for item in items),
            70,
        )
        package_items = BillItem.objects.filter(bill=self.bill, item_type="guest")
        self.assertEqual(package_items.count(), 2)
        self.assertEqual(
            set(package_items.values_list("final_amount", flat=True)),
            {Decimal("100.00")},
        )
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_amount, 270)

    def test_activity_items_are_created_only_for_assigned_guests(self):
        self.guests[0].activities.set([self.activities[0]])
        self.guests[1].activities.set([self.activities[1]])

        sync_booking_bill_items(self.bill)

        items = BillItem.objects.filter(bill=self.bill, item_type="activity")
        self.assertEqual(
            set(items.values_list("booking_guest_id", "activity_id")),
            {
                (self.guests[0].id, self.activities[0].id),
                (self.guests[1].id, self.activities[1].id),
            },
        )
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_amount, 235)

    def test_activity_discount_is_a_separate_negative_bill_item(self):
        affiliate = Affiliate.objects.create(name="Kayak partner")
        activity = self.activities[0]
        activity.discount_amount = Decimal("5.00")
        activity.affiliate = affiliate
        activity.save()

        sync_booking_bill_items(self.bill)
        sync_booking_bill_items(self.bill)

        activity_items = BillItem.objects.filter(
            bill=self.bill,
            activity=activity,
            item_type="activity",
        )
        discount_items = BillItem.objects.filter(
            bill=self.bill,
            activity=activity,
            item_type="discount",
        )
        self.assertEqual(activity_items.count(), 2)
        self.assertEqual(discount_items.count(), 2)
        self.assertEqual(
            set(discount_items.values_list("final_amount", flat=True)),
            {Decimal("-5.00")},
        )
        self.assertEqual(
            set(activity_items.values_list("affiliate_id", flat=True)),
            {affiliate.id},
        )
        serialized_activity = AdminBillItemSerializer(activity_items.first()).data
        self.assertEqual(serialized_activity["activity_name"], activity.name)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_amount, 260)

    def test_package_fees_are_scoped_discounted_and_idempotent(self):
        for booking_guest in self.guests:
            booking_guest.activities.clear()
        affiliate = Affiliate.objects.create(name="Package partner")
        per_guest_fee = FeeType.objects.create(
            name="Equipment rental",
            default_amount="10.00",
        )
        booking_fee = FeeType.objects.create(
            name="Transport",
            default_amount="50.00",
        )
        PackageBillItem.objects.create(
            package=self.package,
            fee_type=per_guest_fee,
            base_amount="10.00",
            discount_amount="2.00",
            billing_scope="guest",
            affiliate=affiliate,
        )
        PackageBillItem.objects.create(
            package=self.package,
            fee_type=booking_fee,
            base_amount="50.00",
            discount_amount="5.00",
            billing_scope="booking",
        )

        sync_booking_bill_items(self.bill)
        sync_booking_bill_items(self.bill)

        fee_items = BillItem.objects.filter(bill=self.bill, item_type="fee")
        discount_items = BillItem.objects.filter(bill=self.bill, item_type="discount")
        self.assertEqual(fee_items.count(), 3)
        self.assertEqual(discount_items.count(), 3)
        self.assertEqual(
            set(fee_items.filter(fee_type=per_guest_fee).values_list(
                "booking_guest_id", flat=True
            )),
            {guest.id for guest in self.guests},
        )
        self.assertEqual(
            fee_items.get(fee_type=booking_fee).booking_guest_id,
            None,
        )
        self.assertEqual(
            set(discount_items.values_list("final_amount", flat=True)),
            {Decimal("-2.00"), Decimal("-5.00")},
        )
        self.assertEqual(
            set(fee_items.filter(fee_type=per_guest_fee).values_list(
                "affiliate_id", flat=True
            )),
            {affiliate.id},
        )
        serialized_fee = AdminBillItemSerializer(
            fee_items.filter(fee_type=per_guest_fee).first()
        ).data
        self.assertEqual(serialized_fee["package_fee_type_name"], per_guest_fee.name)
        self.bill.refresh_from_db()
        self.bill.recalculate_total()
        self.assertEqual(self.bill.total_amount, 261)

        digest = package_digest(self.package)
        self.assertIn("₱8.00 (was ₱10.00; save ₱2.00) · per guest", digest)
        self.assertIn("₱45.00 (was ₱50.00; save ₱5.00) · per booking", digest)

    def test_admin_can_prepare_full_breakdown_before_issuing(self):
        activity = self.activities[0]
        activity.discount_amount = Decimal("5.00")
        activity.save()
        fee_type = FeeType.objects.create(
            name="Equipment rental",
            default_amount="30.00",
        )
        PackageBillItem.objects.create(
            package=self.package,
            fee_type=fee_type,
            base_amount="30.00",
            discount_amount="5.00",
            billing_scope="booking",
        )
        admin = get_user_model().objects.create_user(
            email="bill-preparer@example.com",
            username="bill-preparer",
            password="test-password",
            is_staff=True,
        )
        client = APIClient()
        client.force_authenticate(user=admin)

        response = client.post(
            f"/api/site_admin/bills/{self.bill.id}/prepare/",
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], "draft")
        self.assertEqual(len(response.data["items"]), 10)
        self.assertEqual(self.bill.items.filter(item_type="guest").count(), 2)
        self.assertEqual(self.bill.items.filter(item_type="activity").count(), 4)
        self.assertEqual(self.bill.items.filter(item_type="fee").count(), 1)
        self.assertEqual(self.bill.items.filter(item_type="discount").count(), 3)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_amount, Decimal("285.00"))

        repeated_response = client.post(
            f"/api/site_admin/bills/{self.bill.id}/prepare/",
            {},
            format="json",
        )
        self.assertEqual(repeated_response.status_code, 200, repeated_response.data)
        self.assertEqual(self.bill.items.count(), 10)

    def test_bill_exposes_booking_guest_ids_for_item_assignment(self):
        data = AdminBillSerializer(self.bill).data

        self.assertEqual(
            data["booking_guests"],
            [
                {"id": guest.id, "full_name": guest.guest.full_name}
                for guest in self.guests
            ],
        )

    def test_affiliate_commission_uses_final_item_amount_and_snapshots_rate(self):
        affiliate = Affiliate.objects.create(
            name="Island partner",
            default_commission_rate=10,
        )
        item = BillItem.objects.create(
            bill=self.bill,
            item_type="fee",
            description="Partner service",
            base_amount="60.00",
            discount_amount="10.00",
            affiliate=affiliate,
        )
        self.assertEqual(item.affiliate_commission_amount, Decimal("50.00"))

        item.affiliate_commission_type = "percentage"
        item.affiliate_commission_rate = None
        item.save()
        self.assertEqual(item.affiliate_commission_rate, Decimal("10.00"))
        self.assertEqual(item.affiliate_commission_amount, Decimal("5.00"))

        affiliate.default_commission_rate = 25
        affiliate.save()
        item.refresh_from_db()
        self.assertEqual(item.affiliate_commission_amount, Decimal("5.00"))

        item.affiliate_commission_rate = Decimal("20.00")
        item.save()
        self.assertEqual(item.affiliate_commission_amount, Decimal("10.00"))

    def test_fee_type_default_affiliate_is_applied_to_new_bill_items(self):
        affiliate = Affiliate.objects.create(name="Fee partner")
        fee_type = FeeType.objects.create(
            name="Equipment rental",
            default_amount="40.00",
            default_affiliate=affiliate,
        )
        serializer = AdminBillItemSerializer(data={
            "bill": self.bill.id,
            "item_type": "fee",
            "fee_type": fee_type.id,
            "base_amount": "40.00",
        })

        self.assertTrue(serializer.is_valid(), serializer.errors)
        item = serializer.save()

        self.assertEqual(item.affiliate, affiliate)
        self.assertEqual(item.affiliate_commission_type, "full_amount")
        self.assertEqual(item.affiliate_commission_amount, Decimal("40.00"))

    def test_issuing_bill_generates_activity_items_and_a_pdf(self):
        with (
            patch("billing.services.bill_workflow.attach_bill_pdf") as attach_pdf,
        ):
            self.bill.issue()

            self.bill.refresh_from_db()
            self.assertEqual(self.bill.status, "issued")
            self.assertEqual(
                self.bill.items.filter(item_type="activity").count(),
                4,
            )
            self.assertEqual(
                self.bill.items.filter(item_type="guest").count(),
                2,
            )
            self.assertEqual(self.bill.total_amount, 270)
            self.assertEqual(self.bill.payment_method, "Walk-in")
            self.assertFalse(self.bill.qr_code)
            attach_pdf.assert_called_once_with(self.bill)

    def test_bill_pdf_is_generated_without_weasyprint(self):
        sync_booking_bill_items(self.bill)

        self.assertTrue(generate_bill_pdf(self.bill).startswith(b"%PDF-"))


class AffiliateAdminApiTests(TestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            email="affiliate-admin@example.com",
            username="affiliate-admin",
            password="test-password",
            is_staff=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_admin_can_create_and_update_affiliates(self):
        response = self.client.post(
            reverse("admin-affiliate-list"),
            {
                "name": "Reef Tours",
                "email": "partner@example.com",
                "phone": "555-0100",
                "notes": "Local referral partner",
                "default_commission_rate": "12.50",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        affiliate_id = response.data["id"]

        response = self.client.patch(
            reverse("admin-affiliate-detail", kwargs={"pk": affiliate_id}),
            {"is_active": False},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data["is_active"])

        response = self.client.patch(
            reverse("admin-affiliate-detail", kwargs={"pk": affiliate_id}),
            {"default_commission_rate": "17.50"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["default_commission_rate"], "17.50")

    def test_admin_can_set_a_fee_type_default_affiliate(self):
        affiliate = Affiliate.objects.create(name="Default fee partner")

        response = self.client.post(
            "/api/site_admin/fee-types/",
            {
                "name": "Equipment rental",
                "default_amount": "40.00",
                "default_affiliate": affiliate.id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["default_affiliate"], affiliate.id)


class PaymentMethodAdminApiTests(TestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            email="payment-admin@example.com",
            username="payment-admin",
            password="test-password",
            is_staff=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_admin_can_upload_qr_and_public_api_only_lists_active_methods(self):
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            response = self.client.post(
                "/api/site_admin/payment-methods/",
                {
                    "name": "GCash",
                    "is_active": "true",
                    "qr_code": SimpleUploadedFile(
                        "gcash.png",
                        b"qr image",
                        content_type="image/png",
                    ),
                },
                format="multipart",
            )

            self.assertEqual(response.status_code, 201, response.data)
            self.assertTrue(response.data["qr_code"].endswith(".png"))
            PaymentMethod.objects.create(
                name="Hidden method",
                qr_code=SimpleUploadedFile(
                    "hidden.png",
                    b"qr image",
                    content_type="image/png",
                ),
                is_active=False,
            )

            response = self.client.get(reverse("payment-method-list"))

            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                [method["name"] for method in response.data],
                ["GCash", "Walk-in"],
            )
            walk_in = next(
                method for method in response.data if method["name"] == "Walk-in"
            )
            self.assertIsNone(walk_in["qr_code"])

    def test_walk_in_can_be_created_without_a_qr_but_other_methods_cannot(self):
        PaymentMethod.objects.get(name="Walk-in").delete()

        response = self.client.post(
            "/api/site_admin/payment-methods/",
            {"name": "Bank transfer", "is_active": "true"},
            format="multipart",
        )
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("qr_code", response.data)

        response = self.client.post(
            "/api/site_admin/payment-methods/",
            {"name": "Walk-in", "is_active": "true"},
            format="multipart",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIsNone(response.data["qr_code"])

    def test_admin_cannot_delete_default_walk_in(self):
        walk_in = PaymentMethod.objects.get(name="Walk-in")

        response = self.client.delete(
            f"/api/site_admin/payment-methods/{walk_in.id}/"
        )

        self.assertEqual(response.status_code, 403, response.data)
        self.assertTrue(PaymentMethod.objects.filter(pk=walk_in.pk).exists())

    def test_walk_in_only_allows_changing_customer_availability(self):
        walk_in = PaymentMethod.objects.get(name="Walk-in")
        url = f"/api/site_admin/payment-methods/{walk_in.id}/"

        response = self.client.patch(url, {"is_active": False}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data["is_active"])

        response = self.client.patch(
            url,
            {"name": "Cash"},
            format="json",
        )
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("name", response.data)

        response = self.client.patch(
            url,
            {"is_archived": True},
            format="json",
        )
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("is_archived", response.data)

    def test_archived_methods_are_hidden_from_customers_and_can_be_restored(self):
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            method = PaymentMethod.objects.create(
                name="Bank transfer",
                qr_code=SimpleUploadedFile(
                    "bank-transfer.png",
                    b"qr image",
                    content_type="image/png",
                ),
            )
            url = f"/api/site_admin/payment-methods/{method.id}/"

            response = self.client.patch(
                url,
                {"is_archived": True, "is_active": False},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertTrue(response.data["is_archived"])
            self.assertFalse(response.data["is_active"])

            public_response = self.client.get(reverse("payment-method-list"))
            self.assertEqual(
                [item["name"] for item in public_response.data],
                ["Walk-in"],
            )

            response = self.client.patch(
                url,
                {"is_archived": False},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assertFalse(response.data["is_archived"])
            self.assertFalse(response.data["is_active"])

class BillPaymentMethodQrTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="payment-qr-test@example.com",
            password="test-password",
            username="payment-qr-test",
        )
        self.package = TourPackage.objects.create(
            name="Payment QR Tour",
            digest="A tour",
            description="A tour for payment QR tests",
            base_price="100.00",
        )

    def test_bill_uses_the_selected_method_qr_and_walk_in_has_no_qr(self):
        import qrcode
        from io import BytesIO

        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            qr_buffer = BytesIO()
            qrcode.make("uploaded payment QR").save(qr_buffer, format="PNG")
            qr_contents = qr_buffer.getvalue()
            payment_method = PaymentMethod.objects.create(
                name="Card transfer",
                qr_code=SimpleUploadedFile(
                    "card-transfer.png",
                    qr_contents,
                    content_type="image/png",
                ),
            )
            booking = Booking.objects.create(
                tourist=self.user,
                package=self.package,
                payment_method=payment_method.name,
            )
            bill = booking.bill

            self.assertEqual(bill.payment_method, payment_method.name)
            with patch("billing.services.bill_workflow.attach_bill_pdf"):
                bill.issue()

            bill.refresh_from_db()
            with bill.qr_code.open("rb") as saved_qr:
                self.assertEqual(saved_qr.read(), qr_contents)
            self.assertTrue(generate_bill_pdf(bill).startswith(b"%PDF-"))

            walk_in_booking = Booking.objects.create(
                tourist=self.user,
                package=self.package,
                payment_method="Walk-in",
            )
            walk_in_bill = walk_in_booking.bill
            with patch("billing.services.bill_workflow.attach_bill_pdf"):
                walk_in_bill.issue()

            walk_in_bill.refresh_from_db()
            self.assertEqual(walk_in_bill.payment_method, "Walk-in")
            self.assertFalse(walk_in_bill.qr_code)
            self.assertTrue(generate_bill_pdf(walk_in_bill).startswith(b"%PDF-"))

    def test_bill_pdf_uses_configured_website_name(self):
        SiteConfiguration.objects.create(
            website_name="Aposmart",
            about_us="Visitor information",
        )
        bill = Booking.objects.create(
            tourist=self.user,
            package=self.package,
        ).bill

        with patch("billing.services.bill_pdf.SimpleDocTemplate") as document_factory:
            generate_bill_pdf(bill)

        story = document_factory.return_value.build.call_args.args[0]
        self.assertEqual(story[0].getPlainText(), "Aposmart")

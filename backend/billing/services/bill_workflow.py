from django.utils import timezone
from .bill_pdf import attach_bill_pdf
from .bill_qr import apply_payment_method_qr
from billing.models import BillItem
import logging

logger = logging.getLogger(__name__)


def sync_booking_bill_items(bill):
    guests = bill.booking.booking_guests.select_related("guest")

    for booking_guest in guests:
        if bill.booking.package and not BillItem.objects.filter(
            bill=bill,
            booking_guest=booking_guest,
            item_type="guest",
        ).exists():
            BillItem.objects.create(
                bill=bill,
                booking_guest=booking_guest,
                item_type="guest",
                base_amount=bill.base_amount,
                discount_amount=0,
            )

        for activity in booking_guest.activities.all():
            BillItem.objects.get_or_create(
                bill=bill,
                booking_guest=booking_guest,
                activity=activity,
                item_type="activity",
                defaults={
                    "description": activity.name,
                    "base_amount": activity.extra_price,
                    "discount_amount": 0,
                    "affiliate": activity.affiliate,
                },
            )
            if activity.discount_amount:
                BillItem.objects.get_or_create(
                    bill=bill,
                    booking_guest=booking_guest,
                    activity=activity,
                    item_type="discount",
                    defaults={
                        "description": f"Discount: {activity.name}",
                        "base_amount": activity.discount_amount,
                    },
                )

    if not bill.booking.package:
        return

    package_bill_items = bill.booking.package.package_bill_items.select_related(
        "fee_type",
        "affiliate",
        "fee_type__default_affiliate",
    )
    for package_bill_item in package_bill_items:
        package_guests = (
            guests
            if package_bill_item.billing_scope == "guest"
            else [None]
        )
        for booking_guest in package_guests:
            BillItem.objects.get_or_create(
                bill=bill,
                booking_guest=booking_guest,
                package_bill_item=package_bill_item,
                item_type="fee",
                defaults={
                    "fee_type": package_bill_item.fee_type,
                    "description": package_bill_item.fee_type.name,
                    "base_amount": package_bill_item.base_amount,
                    "affiliate": (
                        package_bill_item.affiliate
                        or package_bill_item.fee_type.default_affiliate
                    ),
                },
            )
            if package_bill_item.discount_amount:
                BillItem.objects.get_or_create(
                    bill=bill,
                    booking_guest=booking_guest,
                    package_bill_item=package_bill_item,
                    item_type="discount",
                    defaults={
                        "fee_type": package_bill_item.fee_type,
                        "description": (
                            f"Discount: {package_bill_item.fee_type.name}"
                        ),
                        "base_amount": package_bill_item.discount_amount,
                    },
                )


def issue_bill(bill):
    logger.info("ISSUE_BILL ENTERED bill=%s status=%s", bill.pk, bill.status)

    if bill.status != "draft":
        raise ValueError("Only draft bills can be issued")

    # 1. Add package and selected activities as per-guest line items.
    sync_booking_bill_items(bill)

    # 2. Finalize totals.
    bill.recalculate_total(commit=True)

    # 3. Ensure reference number (Bill.save() auto-generates if missing).
    if not bill.reference_no:
        bill.save(update_fields=["reference_no"])

    # 4. Snapshot the QR uploaded for this payment method, if it has one.
    if apply_payment_method_qr(bill):
        bill.save(update_fields=["qr_code"])

    # 5. Update bill status.
    bill.status = "issued"
    bill.issued_at = timezone.now()
    bill.save(update_fields=["status", "issued_at"])

    logger.info("Payment method QR available: %s", bool(bill.qr_code))

    # 6. Generate official PDF document.
    attach_bill_pdf(bill)

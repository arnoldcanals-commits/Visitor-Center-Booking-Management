from django.core.validators import FileExtensionValidator, MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from api.models import Booking, BookingGuest, BaseModel
from decimal import Decimal, ROUND_HALF_UP
import uuid, os
import logging

logger = logging.getLogger(__name__)


def random_filename(instance, filename):
    ext = os.path.splitext(filename)[1]
    return f"{uuid.uuid4().hex}{ext}"


def payment_method_qr_filename(instance, filename):
    return f"payment-methods/{random_filename(instance, filename)}"


# =====================================================
# Templates & Fee Types
# =====================================================
class BillTemplate(models.Model):
    name = models.CharField(max_length=100)
    template_file = models.FileField(upload_to=random_filename)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class FeeType(BaseModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    default_amount = models.DecimalField(max_digits=10, decimal_places=2)
    default_affiliate = models.ForeignKey(
        "Affiliate",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="default_fee_types",
    )
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class PaymentMethod(models.Model):
    name = models.CharField(max_length=100, unique=True)
    qr_code = models.FileField(
        upload_to=payment_method_qr_filename,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"])],
        blank=True,
    )
    is_active = models.BooleanField(default=True)
    is_archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Affiliate(BaseModel):
    name = models.CharField(max_length=150)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    notes = models.TextField(blank=True)
    default_commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )

    def __str__(self):
        return self.name


class PackageBillItem(models.Model):
    BILLING_SCOPE_CHOICES = [
        ("booking", "Once per booking"),
        ("guest", "Per guest"),
    ]

    package = models.ForeignKey(
        "api.TourPackage",
        on_delete=models.CASCADE,
        related_name="package_bill_items",
    )
    fee_type = models.ForeignKey(
        FeeType,
        on_delete=models.CASCADE,
        related_name="package_bill_items",
    )
    base_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    billing_scope = models.CharField(
        max_length=10,
        choices=BILLING_SCOPE_CHOICES,
        default="booking",
    )
    affiliate = models.ForeignKey(
        Affiliate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="package_bill_items",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["package", "fee_type"],
                name="uniq_package_fee_type",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_amount__lte=models.F("base_amount")),
                name="package_fee_discount_not_over_price",
            ),
        ]

    def __str__(self):
        return f"{self.fee_type.name} for {self.package.name}"


# =====================================================
# Bill
# =====================================================
class Bill(models.Model):
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("issued", "Issued"),
        ("paid", "Paid"),
        ("verified", "Verified"),
        ("rejected", "Rejected"),
    ]

    VALID_TRANSITIONS = {
        "draft": {"issued"},
        "issued": {"paid", "rejected"},
        "paid": {"verified"},
        "verified": set(),
        "rejected": set(),
    }

    STATUS_TIMESTAMP_FIELD = {
        "issued": "issued_at",
        "paid": "paid_at",
        "verified": "verified_at",
        "rejected": "rejected_at",
    }

    booking = models.OneToOneField(
        Booking,
        on_delete=models.CASCADE,
        related_name="bill"
    )

    template = models.ForeignKey(
        BillTemplate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bills"
    )

    base_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")

    issued_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    rejected_at = models.DateTimeField(null=True, blank=True)

    bill_document = models.FileField(upload_to=random_filename, blank=True, null=True)
    transaction_image = models.ImageField(upload_to=random_filename, blank=True, null=True)
    transaction_number = models.CharField(max_length=255, blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    reference_no = models.CharField(
        max_length=50,
        unique=True,
        editable=False
    )

    qr_code = models.ImageField(upload_to="bill_qr/", null=True, blank=True)

    payment_method = models.CharField(max_length=100, default="Walk-in")
    payment_status = models.CharField(max_length=20, default="unpaid")

    # ------------------------------
    # Save
    # ------------------------------
    def save(self, *args, **kwargs):
        is_new = self.pk is None

        # Generate reference number once
        if not self.reference_no:
            self.reference_no = f"BILL-{uuid.uuid4().hex[:10].upper()}"

        old_status = None
        if not is_new:
            old_status = (
                Bill.objects
                .filter(pk=self.pk)
                .values_list("status", flat=True)
                .first()
            )

        # Status validation
        if old_status and self.status != old_status:
            allowed = self.VALID_TRANSITIONS.get(old_status, set())
            if self.status not in allowed:
                raise ValueError(
                    f"Invalid bill status transition: {old_status} → {self.status}"
                )

        # Status timestamp handling
        timestamp_field = None
        if old_status and self.status != old_status:
            timestamp_field = self.STATUS_TIMESTAMP_FIELD.get(self.status)
            if timestamp_field and getattr(self, timestamp_field) is None:
                setattr(self, timestamp_field, timezone.now())

        # Initial base amount (BEFORE save so instance stays correct)
        if is_new and self.booking and getattr(self.booking, "package", None):
            self.base_amount = self.booking.package.base_price
            self.total_amount = self.booking.package.base_price
        if is_new and self.booking and self.booking.payment_method:
            self.payment_method = self.booking.payment_method

        # Ensure timestamps are saved even with update_fields
        update_fields = kwargs.get("update_fields")
        if update_fields and timestamp_field:
            kwargs["update_fields"] = set(update_fields) | {timestamp_field}

        super().save(*args, **kwargs)

    # ------------------------------
    # Domain actions
    # ------------------------------
    def issue(self):
        if self.status != "draft":
            raise ValueError("Only draft bills can be issued")

        from billing.services.bill_workflow import issue_bill
        issue_bill(self)

    def mark_paid(self):
        if self.status != "issued":
            raise ValueError("Bill must be issued before payment")
        self.status = "paid"
        self.save(update_fields=["status"])

    def verify(self):
        if self.status != "paid":
            raise ValueError("Bill must be paid before verification")
        self.status = "verified"
        self.save(update_fields=["status"])

    def reject(self):
        if self.status not in {"draft", "issued"}:
            raise ValueError("Only draft or issued bills can be rejected")
        self.status = "rejected"
        self.save(update_fields=["status"])

    # ------------------------------
    # Recalculate total
    # ------------------------------
    def recalculate_total(self, commit=True):
        if self.status != "draft":
            return self.total_amount

        # Count booking guests instead of direct guests
        guest_count = max(self.booking.booking_guests.count(), 1)

        items_total = self.items.aggregate(
            total=models.Sum("final_amount")
        )["total"] or 0

        new_total =  items_total

        if commit:
            self.total_amount = new_total
            self.save(update_fields=["total_amount"])

        return new_total

    def __str__(self):
        return f"Bill #{self.id} – Booking {self.booking.id}"


# =====================================================
# Bill Items
# =====================================================
class BillItem(models.Model):
    ITEM_TYPE_CHOICES = [
        ("guest", "Guest Charge"),
        ("fee", "Additional Fee"),
        ("activity", "Activity"),
        ("discount", "Discount"),
    ]

    bill = models.ForeignKey(
        Bill,
        on_delete=models.CASCADE,
        related_name="items"
    )

    affiliate = models.ForeignKey(
        Affiliate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bill_items",
    )
    AFFILIATE_COMMISSION_TYPE_CHOICES = [
        ("full_amount", "Full item amount"),
        ("percentage", "Percentage"),
    ]
    affiliate_commission_type = models.CharField(
        max_length=20,
        choices=AFFILIATE_COMMISSION_TYPE_CHOICES,
        default="full_amount",
    )
    affiliate_commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )

    item_type = models.CharField(
        max_length=10,
        choices=ITEM_TYPE_CHOICES,
        default="guest"
    )

    booking_guest = models.ForeignKey(
        BookingGuest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="billing_items"
    )

    fee_type = models.ForeignKey(
        FeeType,
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )

    activity = models.ForeignKey(
        "api.Activity",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="billing_items",
    )
    package_bill_item = models.ForeignKey(
        PackageBillItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bill_items",
    )

    description = models.CharField(max_length=255, blank=True)
    base_amount = models.DecimalField(max_digits=10, decimal_places=2, blank=True, null=True)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    final_amount = models.DecimalField(max_digits=10, decimal_places=2, editable=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["bill", "booking_guest", "activity"],
                condition=models.Q(item_type="activity"),
                name="uniq_bill_guest_activity",
            ),
            models.UniqueConstraint(
                fields=["bill", "booking_guest", "activity"],
                condition=models.Q(item_type="discount", activity__isnull=False),
                name="uniq_activity_discount_bill_guest",
            ),
            models.UniqueConstraint(
                fields=["bill", "package_bill_item"],
                condition=models.Q(
                    item_type="fee",
                    package_bill_item__isnull=False,
                    booking_guest__isnull=True,
                ),
                name="uniq_booking_package_fee_item",
            ),
            models.UniqueConstraint(
                fields=["bill", "package_bill_item", "booking_guest"],
                condition=models.Q(
                    item_type="fee",
                    package_bill_item__isnull=False,
                    booking_guest__isnull=False,
                ),
                name="uniq_guest_package_fee_item",
            ),
            models.UniqueConstraint(
                fields=["bill", "package_bill_item"],
                condition=models.Q(
                    item_type="discount",
                    package_bill_item__isnull=False,
                    booking_guest__isnull=True,
                ),
                name="uniq_booking_package_fee_discount",
            ),
            models.UniqueConstraint(
                fields=["bill", "package_bill_item", "booking_guest"],
                condition=models.Q(
                    item_type="discount",
                    package_bill_item__isnull=False,
                    booking_guest__isnull=False,
                ),
                name="uniq_guest_package_fee_discount",
            ),
        ]

    # ------------------------------
    # Save
    # ------------------------------
    def save(self, *args, **kwargs):
        is_new = self.pk is None

        if not self.affiliate_id:
            self.affiliate_commission_type = "full_amount"
            self.affiliate_commission_rate = None
        elif self.affiliate_commission_type == "percentage":
            if self.affiliate_commission_rate is None:
                self.affiliate_commission_rate = (
                    self.affiliate.default_commission_rate
                )
            if self.affiliate_commission_rate is None:
                raise ValueError(
                    "Percentage commission requires an affiliate default or item rate."
                )
        else:
            self.affiliate_commission_rate = None

        if self.booking_guest:
            if self.booking_guest.booking_id != self.bill.booking_id:
                raise ValueError("Guest does not belong to this bill’s booking")

        if self.item_type == "guest" and self.booking_guest:
            package = self.bill.booking.package
            package_name = package.name if package else "Package"
            self.description = f"{package_name} package"
            self.base_amount = self.bill.base_amount if self.base_amount is None else self.base_amount

        if self.item_type == "fee" and self.fee_type:
            self.description = self.fee_type.name
            if self.package_bill_item_id:
                if self.package_bill_item.package_id != self.bill.booking.package_id:
                    raise ValueError("Package fee item does not belong to this booking's package")
                if self.base_amount is None:
                    self.base_amount = self.package_bill_item.base_amount
                if not self.affiliate_id:
                    self.affiliate = (
                        self.package_bill_item.affiliate
                        or self.fee_type.default_affiliate
                    )
            else:
                self.base_amount = self.fee_type.default_amount

        if self.item_type == "activity":
            if not self.booking_guest or not self.activity:
                raise ValueError("Activity bill items require an activity and booking guest")
            booking = self.booking_guest.booking
            if (
                self.activity.package_id != booking.package_id
                or not booking.selected_activities.filter(pk=self.activity_id).exists()
                or not self.booking_guest.activities.filter(pk=self.activity_id).exists()
            ):
                raise ValueError("Activity must be selected for this booking guest")
            self.description = self.activity.name
            self.base_amount = (
                self.activity.extra_price if self.base_amount is None else self.base_amount
            )
            if not self.affiliate_id:
                self.affiliate = self.activity.affiliate

        if self.item_type == "discount":
            amount = Decimal(str(self.base_amount or 0))
            self.base_amount = abs(amount)
            self.discount_amount = 0
            self.affiliate = None
            self.affiliate_commission_rate = None
            if not self.description and self.activity_id:
                self.description = f"Discount: {self.activity.name}"
            elif not self.description and self.package_bill_item_id:
                self.description = f"Discount: {self.package_bill_item.fee_type.name}"
            if self.package_bill_item_id and (
                self.package_bill_item.package_id != self.bill.booking.package_id
            ):
                raise ValueError("Package fee discount does not belong to this booking's package")

        if self.base_amount is None:
            self.base_amount = 0

        base = Decimal(str(self.base_amount or 0))
        discount = Decimal(str(self.discount_amount or 0))
        self.final_amount = (
            -base
            if self.item_type == "discount"
            else max(base - discount, Decimal("0.00"))
        )

        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | {
                "affiliate_commission_type",
                "affiliate_commission_rate",
                "final_amount",
            }

        super().save(*args, **kwargs)

        if is_new:
            self.bill.recalculate_total(commit=True)

    def __str__(self):
        return f"{self.description} – {self.final_amount}"

    @property
    def affiliate_commission_amount(self):
        if not self.affiliate_id:
            return Decimal("0.00")
        if self.affiliate_commission_type == "full_amount":
            return Decimal(str(self.final_amount or 0)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        if self.affiliate_commission_rate is None:
            raise ValueError(
                "Percentage commission is missing its saved commission rate."
            )
        return (
            Decimal(str(self.final_amount or 0))
            * Decimal(str(self.affiliate_commission_rate))
            / Decimal("100")
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

# billing/serializers/admin.py
from rest_framework import serializers
from billing.models import (
    BillTemplate,
    FeeType,
    PaymentMethod,
    Affiliate,
    Bill,
    BillItem,
)
from api.models import BookingGuest


# =====================================================
# BILL TEMPLATE
# =====================================================
class AdminBillTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BillTemplate
        fields = [
            "id",
            "name",
            "template_file",
            "is_active",
            "created_at",
        ]


# =====================================================
# FEE TYPE
# =====================================================
class AdminFeeTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeType
        fields = [
            "id",
            "name",
            "description",
            "default_amount",
            "default_affiliate",
            "is_active",
            "is_archived",
        ]


class AdminPaymentMethodSerializer(serializers.ModelSerializer):
    qr_code = serializers.FileField(required=False)

    class Meta:
        model = PaymentMethod
        fields = ["id", "name", "qr_code", "is_active", "is_archived", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        name = attrs.get("name", getattr(self.instance, "name", "")).strip()
        qr_code = attrs.get("qr_code", getattr(self.instance, "qr_code", None))
        is_walk_in = (
            self.instance is not None
            and self.instance.name.strip().casefold() == "walk-in"
        )

        if is_walk_in:
            if "name" in attrs and name != self.instance.name:
                raise serializers.ValidationError(
                    {"name": "The default Walk-in payment method cannot be renamed."}
                )
            if "qr_code" in attrs:
                raise serializers.ValidationError(
                    {"qr_code": "The default Walk-in payment method cannot be edited."}
                )
            if attrs.get("is_archived", self.instance.is_archived):
                raise serializers.ValidationError(
                    {"is_archived": "The default Walk-in payment method cannot be archived."}
                )

        if not qr_code and name.casefold() != "walk-in":
            raise serializers.ValidationError(
                {"qr_code": "Upload a QR code image unless this is the Walk-in method."}
            )

        is_archived = attrs.get(
            "is_archived",
            getattr(self.instance, "is_archived", False),
        )
        if is_archived:
            if attrs.get("is_active") is True:
                raise serializers.ValidationError(
                    {"is_active": "Unarchive this payment method before activating it."}
                )
            attrs["is_active"] = False
        return attrs

    def validate_name(self, value):
        return value.strip()


# =====================================================
# BILL ITEM
# =====================================================
class AdminBillItemSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(
        source="booking_guest.guest.full_name",
        read_only=True,
        allow_null=True,
    )
    booking_guest = serializers.PrimaryKeyRelatedField(
        queryset=BookingGuest.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    fee_type_name = serializers.CharField(
        source="fee_type.name",
        read_only=True,
        allow_null=True,
    )
    class Meta:
        model = BillItem
        fields = [
            "id",
            "bill",
            "item_type",
          
            "booking_guest",
            "guest_name",
            "fee_type",
            "fee_type_name",
            "description",
            "base_amount",
            "discount_amount",
            "final_amount",
            "created_at",
        ]
        read_only_fields = ["final_amount", "created_at"]

# =====================================================
# BILL
# =====================================================
# billing/serializers/admin.py
from rest_framework import serializers
from billing.models import Affiliate, Bill, BillItem, BillTemplate, FeeType


# =====================================================
# BILL ITEM
# =====================================================
class AdminBillItemSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(
        source="booking_guest.guest.full_name",
        read_only=True,
        allow_null=True,
    )
    booking_guest = serializers.PrimaryKeyRelatedField(
        queryset=BookingGuest.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    fee_type_name = serializers.CharField(
        source="fee_type.name",
        read_only=True,
        allow_null=True,
    )
    activity_name = serializers.CharField(
        source="activity.name",
        read_only=True,
        allow_null=True,
    )
    package_fee_type_name = serializers.CharField(
        source="package_bill_item.fee_type.name",
        read_only=True,
        allow_null=True,
    )
    affiliate_name = serializers.CharField(
        source="affiliate.name",
        read_only=True,
        allow_null=True,
    )
    affiliate_commission_amount = serializers.SerializerMethodField()

    class Meta:
        model = BillItem
        fields = [
            "id",
            "bill",
            "item_type",
            
            "booking_guest",
            "guest_name",
            "fee_type",
            "fee_type_name",
            "activity",
            "activity_name",
            "package_bill_item",
            "package_fee_type_name",
            "affiliate",
            "affiliate_name",
            "affiliate_commission_type",
            "affiliate_commission_rate",
            "affiliate_commission_amount",
            "description",
            "base_amount",
            "discount_amount",
            "final_amount",
            "created_at",
        ]
        read_only_fields = ["final_amount", "created_at"]

    def validate(self, attrs):
        bill = attrs.get("bill", getattr(self.instance, "bill", None))
        booking_guest = attrs.get(
            "booking_guest", getattr(self.instance, "booking_guest", None)
        )
        if bill and booking_guest and booking_guest.booking_id != bill.booking_id:
            raise serializers.ValidationError(
                {"booking_guest": "Guest must belong to this bill's booking."}
            )

        fee_type = attrs.get("fee_type", getattr(self.instance, "fee_type", None))
        item_type = attrs.get("item_type", getattr(self.instance, "item_type", None))
        fee_type_changed = (
            self.instance is not None
            and "fee_type" in attrs
            and fee_type != self.instance.fee_type
        )
        becoming_fee = (
            self.instance is not None
            and item_type == "fee"
            and self.instance.item_type != "fee"
        )
        if (
            "affiliate" not in attrs
            and item_type == "fee"
            and (self.instance is None or fee_type_changed or becoming_fee)
        ):
            attrs["affiliate"] = fee_type.default_affiliate if fee_type else None

        affiliate = attrs.get(
            "affiliate", getattr(self.instance, "affiliate", None)
        )
        commission_type = attrs.get(
            "affiliate_commission_type",
            getattr(self.instance, "affiliate_commission_type", "full_amount"),
        )
        commission_rate = attrs.get(
            "affiliate_commission_rate",
            getattr(self.instance, "affiliate_commission_rate", None),
        )
        if affiliate is None:
            attrs["affiliate_commission_type"] = "full_amount"
            attrs["affiliate_commission_rate"] = None
        elif commission_type == "percentage":
            if commission_rate is None:
                commission_rate = affiliate.default_commission_rate
            if commission_rate is None:
                raise serializers.ValidationError({
                    "affiliate_commission_rate": (
                        "Set a default rate for this affiliate or enter an item rate."
                    )
                })
        else:
            attrs["affiliate_commission_rate"] = None
        return attrs

    def get_affiliate_commission_amount(self, obj):
        return str(obj.affiliate_commission_amount)


class AdminAffiliateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Affiliate
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "notes",
            "default_commission_rate",
            "is_active",
            "is_archived",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_archived", "created_at", "updated_at"]


# =====================================================
# BILL
# =====================================================
class AdminBillSerializer(serializers.ModelSerializer):
    booking_id = serializers.IntegerField(source="booking.id", read_only=True)
    booking_guests = serializers.SerializerMethodField()
    tourist_name = serializers.CharField(
        source="booking.tourist.username",
        read_only=True
    )
    reference_no = serializers.CharField(read_only=True)

    items = AdminBillItemSerializer(many=True, read_only=True)

    bill_document = serializers.FileField(use_url=True)
    transaction_image = serializers.ImageField(use_url=True)
    qr_code = serializers.ImageField(use_url=True)

    def get_booking_guests(self, obj):
        return [
            {"id": booking_guest.id, "full_name": booking_guest.guest.full_name}
            for booking_guest in obj.booking.booking_guests.all()
        ]

    class Meta:
        model = Bill
        fields = [
            "id",
            "booking",
            "booking_id",
            "booking_guests",
            "tourist_name",
            "reference_no",

            "template",
            "base_amount",
            "total_amount",

            "status",
            "issued_at",
            "paid_at",
            "verified_at",
            "rejected_at",

            "transaction_number",
            "transaction_image",
            "bill_document",
            "qr_code",

            "payment_method",
            "payment_status",

            "items",
            "created_at",
            "updated_at",
        ]

        # 🔒 HARD LOCK WORKFLOW FIELDS
        read_only_fields = [
            "reference_no",
            "base_amount",
            "total_amount",

            "status",
            "issued_at",
            "paid_at",
            "verified_at",
            "rejected_at",

            "created_at",
            "updated_at",
        ]

from rest_framework import serializers
from django.db import transaction
from django.db.models import Avg
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.db.models import Q
from datetime import timedelta

from ..models import (
    Activity,
    Booking,
    Guest,
    BookingGuest,
    QRCode,
    TourEvent,
    TourPackage,
    Permit,
    TourEventItinerary,
    Review,
    EventStationCheck,
    EventStationGuestCheck,
    EventStationGuideCheck,
    EventStation,
)
from permit.models import Permit as PermitRequest

User = get_user_model()

# ============================================================
# QR CODE
# ============================================================
class QRCodeSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(
        source="booking_guest.guest.full_name",
        read_only=True
    )

    class Meta:
        model = QRCode
        fields = ["id", "code", "guest_name", "created_at"]
        read_only_fields = fields


# ============================================================
# ASSIGNED TOUR GUIDE
# ============================================================
class AssignedTourGuideSerializer(serializers.ModelSerializer):
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "first_name",
            "last_name",
            "phone_number",
            "average_rating",
            "review_count",
        ]

    def get_average_rating(self, obj):
        avg = (
            Review.objects.filter(
                booking__assigned_guide=obj,
                target_type="guide",
            )
            .aggregate(avg=Avg("rating"))
            .get("avg")
        )
        return round(avg, 1) if avg else 0.0

    def get_review_count(self, obj):
        return Review.objects.filter(
            booking__assigned_guide=obj,
            target_type="guide",
        ).count()


# ============================================================
# GUEST
# ============================================================
class GuestSerializer(serializers.ModelSerializer):
    id_document_url = serializers.SerializerMethodField()

    class Meta:
        model = Guest
        fields = [
            "id",
            "full_name",
            "age",
            "gender",
            "id_number",
            "local",
            "id_document_url",
        ]
        read_only_fields = fields

    def get_id_document_url(self, obj):
        request = self.context.get("request")
        if obj.id_document:
            return (
                request.build_absolute_uri(obj.id_document.url)
                if request
                else obj.id_document.url
            )
        return None


# ============================================================
# BOOKING GUEST
# ============================================================
class BookingGuestSerializer(serializers.ModelSerializer):
    guest = GuestSerializer(read_only=True)
    qrcode = QRCodeSerializer(read_only=True)
    activities = serializers.PrimaryKeyRelatedField(many=True, read_only=True)

    class Meta:
        model = BookingGuest
        fields = [
            "id",
            "guest",
            "qrcode",
            "activities",
            "created_at",
        ]
        read_only_fields = fields


class BookingGuestCreateSerializer(serializers.ModelSerializer):
    guest = serializers.PrimaryKeyRelatedField(queryset=Guest.objects.all())
    activities = serializers.PrimaryKeyRelatedField(
        queryset=Activity.objects.filter(is_active=True),
        many=True,
        required=False,
        write_only=True,
    )

    class Meta:
        model = BookingGuest
        fields = ["guest", "activities"]


# ============================================================
# TOUR PACKAGE
# ============================================================
class TourPackageSerializer(serializers.ModelSerializer):
    class Meta:
        model = TourPackage
        fields = ["id", "name", "activities"]


# ============================================================
# ITINERARY
# ============================================================
class TourEventItinerarySerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = TourEventItinerary
        fields = ["id", "file_url", "created_at"]

    def get_file_url(self, obj):
        request = self.context.get("request")
        if obj.file:
            return (
                request.build_absolute_uri(obj.file.url)
                if request
                else obj.file.url
            )
        return None


# ============================================================
# TOUR EVENT
# ============================================================
class TourEventSerializer(serializers.ModelSerializer):
    package = TourPackageSerializer(read_only=True)
    itineraries = TourEventItinerarySerializer(many=True, read_only=True)
    active_itinerary = TourEventItinerarySerializer(read_only=True)
    assigned_guide = AssignedTourGuideSerializer(read_only=True)

    class Meta:
        model = TourEvent
        fields = [
            "id",
            "package",
            "start_date",
            "end_date",
            "itineraries",
            "assigned_guide",
            "active_itinerary",
        ]


# ============================================================
# PERMIT
# ============================================================
class UserPermitSerializer(serializers.ModelSerializer):
    permit_type = serializers.CharField(source="permit_type.name", read_only=True)
    permit_file_url = serializers.SerializerMethodField()

    class Meta:
        model = Permit
        fields = [
            "permit_number",
            "permit_type",
            "issued_date",
            "expiry_date",
            "permit_file_url",
        ]

    def get_permit_file_url(self, obj):
        request = self.context.get("request")
        if obj.generated_file:
            return (
                request.build_absolute_uri(obj.generated_file.url)
                if request
                else obj.generated_file.url
            )
        return None


class PermitRequestSerializer(serializers.ModelSerializer):
    template_name = serializers.CharField(source="template.name", read_only=True)
    generated_pdf_url = serializers.SerializerMethodField()
    signed_pdf_url = serializers.SerializerMethodField()

    class Meta:
        model = PermitRequest
        fields = [
            "id", "booking", "template", "template_name", "status",
            "fee_amount", "generated_pdf_url", "signed_pdf_url", "created_at",
        ]
        read_only_fields = fields

    def _file_url(self, file_field):
        request = self.context.get("request")
        if not file_field:
            return None
        return request.build_absolute_uri(file_field.url) if request else file_field.url

    def get_generated_pdf_url(self, obj):
        return self._file_url(obj.generated_pdf)

    def get_signed_pdf_url(self, obj):
        return self._file_url(obj.signed_pdf)


# ============================================================
# REVIEW
# ============================================================
class ReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source="reviewer.username", read_only=True)
    package = serializers.PrimaryKeyRelatedField(read_only=True)
    tour_guide = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Review
        fields = [
            "id",
            "booking",
            "target_type",
            "package",
            "tour_guide",
            "rating",
            "comment",
            "reviewer_name",
            "created_at",
        ]
        read_only_fields = ["id", "reviewer_name", "created_at"]

    def create(self, validated_data):
        request = self.context["request"]
        validated_data["reviewer"] = request.user

        booking = validated_data["booking"]
        if validated_data["target_type"] == "package":
            validated_data["package"] = booking.package
        elif validated_data["target_type"] == "guide":
            validated_data["tour_guide"] = booking.assigned_guide

        review = Review(**validated_data)
        review.full_clean()
        review.save()
        return review

    def update(self, instance, validated_data):
        # Keep reviewer, booking, target_type the same
        instance.rating = validated_data.get("rating", instance.rating)
        instance.comment = validated_data.get("comment", instance.comment)

        # Automatically set package or guide from booking
        if instance.target_type == "package":
            instance.package = instance.booking.package
        elif instance.target_type == "guide":
            instance.tour_guide = instance.booking.assigned_guide

        instance.full_clean()
        instance.save()
        return instance


# ============================================================
# EVENT STATION CHECKS
# ============================================================
class EventStationGuestCheckSerializer(serializers.ModelSerializer):
    booking_guest = BookingGuestSerializer(read_only=True)

    class Meta:
        model = EventStationGuestCheck
        fields = [
            "id",
            "booking_guest",
            "checked",
            "checked_by",
            "checked_at",
            "checked_latitude",
            "checked_longitude",
        ]
        read_only_fields = ["id", "checked_by", "checked_at"]


class EventStationGuideCheckSerializer(serializers.ModelSerializer):
    guide = AssignedTourGuideSerializer(read_only=True)

    class Meta:
        model = EventStationGuideCheck
        fields = [
            "id",
            "guide",
            "checked",
            "checked_by",
            "checked_at",
            "checked_location",
        ]
        read_only_fields = ["id", "checked_by", "checked_at"]


class EventStationCheckSerializer(serializers.ModelSerializer):
    guest_checks = EventStationGuestCheckSerializer(many=True, read_only=True)
    guide_check = EventStationGuideCheckSerializer(read_only=True)

    class Meta:
        model = EventStationCheck
        fields = [
            "id",
            "event",
            "station",
            "status",
            "guest_checks",
            "guide_check",
            "checked_at",
            "checked_location",
        ]
        read_only_fields = fields

from ..models import Activity  # add to the existing import block

class ActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = [
            "id",
            "name",
            "description",
            "extra_price",
            "discount_amount",
            "is_active",
        ]
        read_only_fields = fields

# ============================================================
# BOOKING
# ============================================================
class BookingSerializer(serializers.ModelSerializer):
    # Read-only
    booking_guests = BookingGuestSerializer(many=True, read_only=True)
    event = TourEventSerializer(read_only=True)
    permit = UserPermitSerializer(read_only=True)
    permit_requests = PermitRequestSerializer(many=True, read_only=True)
    reviews = ReviewSerializer(many=True, read_only=True)
    itinerary = TourEventItinerarySerializer(read_only=True)
    assigned_guide = AssignedTourGuideSerializer(read_only=True)
    package_name = serializers.CharField(source="package.name", read_only=True)
    event_start_date = serializers.DateField(source="event.start_date", read_only=True)
    event_end_date = serializers.DateField(source="event.end_date", read_only=True)
    can_review = serializers.SerializerMethodField()
    event_station_checks = EventStationCheckSerializer(many=True, read_only=True)
    selected_activities = ActivitySerializer(many=True, read_only=True)

    # Write
    package = serializers.PrimaryKeyRelatedField(queryset=TourPackage.objects.all(), write_only=True)
    guests = BookingGuestCreateSerializer(source="booking_guests", many=True, write_only=True)
    activity_ids = serializers.PrimaryKeyRelatedField(
        source="selected_activities",
        queryset=Activity.objects.filter(is_active=True),
        many=True,
        write_only=True,
        required=False,
    )
    payment_method = serializers.CharField(required=False, allow_blank=True, max_length=100)

    class Meta:
        model = Booking
        fields = [
            "id",
            "package",
            "package_name",
            "event",
            "check_in",
            "check_out",
            "payment_method",
            "booking_date",
            "status",
            "assigned_guide",
            "itinerary",
            "booking_guests",
            "guests",
            "event_start_date",
            "event_end_date",
            "permit",
            "permit_requests",
            "reviews",
            "can_review",
            "event_station_checks",
            "requested_cancellation",
            "selected_activities",
            "activity_ids",
        ]
        read_only_fields = [
            "id",
            "event",
            "booking_date",
            "status",
            "assigned_guide",
            "itinerary",
        ]

    def validate(self, attrs):
        package = attrs.get("package")
        activities = attrs.get("selected_activities")
        selected_activity_ids = {activity.id for activity in activities or []}
        if package and activities:
            invalid = [a for a in activities if a.package_id != package.id]
            if invalid:
                raise serializers.ValidationError({
                    "activity_ids": "All selected activities must belong to the chosen package."
                })
        for guest_data in attrs.get("booking_guests", []):
            guest_activities = guest_data.get("activities", [])
            if any(activity.id not in selected_activity_ids for activity in guest_activities):
                raise serializers.ValidationError({
                    "guests": "Guest activities must also be selected for the booking."
                })
            if package and any(
                activity.package_id != package.id for activity in guest_activities
            ):
                raise serializers.ValidationError({
                    "guests": "All guest activities must belong to the chosen package."
                })

        if self.instance is None:
            booking_guests = attrs.get("booking_guests", [])
            guests = [item["guest"] for item in booking_guests]

            check_in = attrs.get("check_in") or timezone.now()
            check_out = attrs.get("check_out") or check_in + timedelta(days=1)
            if check_out <= check_in:
                raise serializers.ValidationError({
                    "check_out": "Check-out must be later than check-in."
                })

            existing_bookings = Booking.objects.filter(
                booking_guests__guest__in=guests,
                status__in=["pending", "approved", "active"],
                is_archived=False,
            ).distinct().prefetch_related("booking_guests")
            overlapping = []
            guest_ids = {guest.id for guest in guests}
            overlapping_guest_names = set()
            for existing in existing_bookings:
                existing_start = existing.check_in
                existing_end = existing.check_out or existing_start + timedelta(days=1)
                if existing_start < check_out and existing_end > check_in:
                    overlapping_guest_names.update(
                        link.guest.full_name
                        for link in existing.booking_guests.select_related("guest").all()
                        if link.guest_id in guest_ids
                    )
            from permit.models import Permit as PermitRequest

            active_requests = PermitRequest.objects.filter(
                guests__in=guests,
                booking__isnull=False,
                status__in=["pending_payment", "paid", "generated"],
            ).select_related("booking").prefetch_related("guests").distinct()
            for permit_request in active_requests:
                existing_start = permit_request.booking.check_in
                existing_end = permit_request.booking.check_out or existing_start + timedelta(days=1)
                if existing_start < check_out and existing_end > check_in:
                    overlapping_guest_names.update(
                        guest.full_name
                        for guest in permit_request.guests.all()
                        if guest.id in guest_ids
                    )
            overlapping.extend(overlapping_guest_names)
            if overlapping:
                raise serializers.ValidationError({
                    "guests": (
                        "A guest already has a pending, approved, or active booking "
                        f"during these dates: {', '.join(sorted(set(overlapping)))}."
                    )
                })

            needs_permit = bool(
                package and package.requires_permit
            )
            if needs_permit and not package.permit_templates.exists():
                raise serializers.ValidationError({
                    "package": "This package requires a permit but has no associated permit templates."
                })
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        guests_data = validated_data.pop("booking_guests", [])
        activities = validated_data.pop("selected_activities", [])

        booking = Booking.objects.create(
            tourist=request.user,
            **validated_data
        )

        if activities:
            booking.selected_activities.set(activities)

        for guest_data in guests_data:
            guest_activities = guest_data.pop("activities", [])
            booking_guest = BookingGuest.objects.create(
                booking=booking,
                **guest_data
            )
            if guest_activities:
                booking_guest.activities.set(guest_activities)

        if booking.package and booking.package.requires_permit:
            from decimal import Decimal
            from permit.models import Permit as PermitRequest

            permit_templates = booking.package.permit_templates.all()
            for template in permit_templates:
                permit_request = PermitRequest.objects.create(
                    created_by=request.user,
                    booking=booking,
                    template=template,
                    fee_amount=Decimal("50.00") * booking.booking_guests.count(),
                )
                permit_request.guests.set(
                    booking.booking_guests.values_list("guest_id", flat=True)
                )

        return booking

    def get_can_review(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False

        user = request.user
        if obj.tourist != user:
            return False

        if obj.status != "completed":
            return False

        return not obj.reviews.filter(reviewer=user).exists()

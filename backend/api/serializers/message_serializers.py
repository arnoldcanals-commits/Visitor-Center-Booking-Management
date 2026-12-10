from rest_framework import serializers

from ..models import BookingMessage


class BookingMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.username", read_only=True)
    recipient_name = serializers.CharField(source="recipient.username", read_only=True)
    package_name = serializers.CharField(
        source="booking.package.name",
        read_only=True,
        allow_null=True,
    )
    guest_replies_enabled = serializers.BooleanField(
        source="booking.guest_replies_enabled",
        read_only=True,
    )

    class Meta:
        model = BookingMessage
        fields = [
            "id", "booking", "package_name", "guest_replies_enabled", "sender", "sender_name",
            "recipient", "recipient_name", "reply_to", "message",
            "date_options", "selected_date", "is_read", "created_at",
        ]
        read_only_fields = [
            "id", "booking", "package_name", "sender", "sender_name",
            "recipient", "recipient_name", "is_read", "created_at",
        ]

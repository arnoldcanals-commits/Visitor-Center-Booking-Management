import json
from datetime import date

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Booking, BookingMessage, Notification
from ..serializers.message_serializers import BookingMessageSerializer


def _is_admin(user):
    return user.is_staff or user.is_superuser or user.role == "admin"


class BookingMessageListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        messages = BookingMessage.objects.filter(
            Q(sender=request.user) | Q(recipient=request.user)
        ).select_related(
            "booking__package", "sender", "recipient", "reply_to"
        )
        booking_id = request.query_params.get("booking")
        if booking_id:
            messages = messages.filter(booking_id=booking_id)
        return Response(
            BookingMessageSerializer(
                messages.order_by("created_at", "id"),
                many=True,
                context={"request": request},
            ).data
        )

    def post(self, request):
        booking_id = request.data.get("booking")
        booking = get_object_or_404(
            Booking.objects.select_related("tourist"),
            pk=booking_id,
        )
        is_admin = _is_admin(request.user)
        if not is_admin and booking.tourist_id != request.user.id:
            raise ValidationError({"booking": "You cannot message about this booking."})
        if not is_admin and not booking.guest_replies_enabled:
            raise ValidationError({
                "message": "You cannot reply to this conversation."
            })

        message_text = str(request.data.get("message", "")).strip()
        selected_date_value = request.data.get("selected_date")
        raw_options = request.data.get("date_options", [])
        if isinstance(raw_options, str):
            try:
                raw_options = json.loads(raw_options)
            except json.JSONDecodeError as error:
                raise ValidationError({
                    "date_options": "Expected a JSON array of ISO dates."
                }) from error
        if not isinstance(raw_options, list):
            raise ValidationError({"date_options": "Expected a list of dates."})

        try:
            parsed_options = [date.fromisoformat(str(value)) for value in raw_options]
        except ValueError as error:
            raise ValidationError({
                "date_options": "Dates must use the YYYY-MM-DD format."
            }) from error
        if len(parsed_options) > 10 or len(parsed_options) != len(set(parsed_options)):
            raise ValidationError({
                "date_options": "Provide up to 10 unique available dates."
            })
        date_options = [value.isoformat() for value in parsed_options]
        if not message_text and not selected_date_value:
            raise ValidationError({"message": "Enter a message."})

        reply_to = None
        selected_date = None
        if request.data.get("reply_to"):
            reply_to = get_object_or_404(
                BookingMessage.objects.select_related("sender"),
                pk=request.data["reply_to"],
                booking=booking,
            )

        if is_admin:
            recipient = booking.tourist
            if selected_date_value:
                raise ValidationError({
                    "selected_date": "Only the visitor can select an offered date."
                })
        else:
            if date_options:
                raise ValidationError({
                    "date_options": "Only administrators can offer available dates."
                })
            if selected_date_value:
                if not reply_to or not _is_admin(reply_to.sender):
                    raise ValidationError({
                        "reply_to": "Select an administrator's date proposal to reply to."
                    })
                try:
                    selected_date = date.fromisoformat(str(selected_date_value))
                except ValueError as error:
                    raise ValidationError({
                        "selected_date": "Date must use the YYYY-MM-DD format."
                    }) from error
                if selected_date.isoformat() not in reply_to.date_options:
                    raise ValidationError({
                        "selected_date": "Choose one of the dates offered in this message."
                    })
            if reply_to and _is_admin(reply_to.sender):
                recipient = reply_to.sender
            else:
                last_admin_message = BookingMessage.objects.filter(
                    booking=booking,
                ).filter(
                    Q(sender__role="admin")
                    | Q(sender__is_staff=True)
                    | Q(sender__is_superuser=True)
                ).order_by("-created_at").first()
                if not last_admin_message:
                    raise ValidationError({
                        "reply_to": "An administrator must message first."
                    })
                recipient = last_admin_message.sender

        instance = BookingMessage.objects.create(
            booking=booking,
            sender=request.user,
            recipient=recipient,
            reply_to=reply_to,
            message=message_text or f"I would like to book {selected_date:%B %d, %Y}.",
            date_options=date_options,
            selected_date=selected_date,
        )
        Notification.objects.create(
            user=recipient,
            notification_type="message",
            title="New client reply" if not is_admin else "New booking message",
            message=(
                f"{request.user.username} replied to booking #{booking.id}."
                if not is_admin
                else f"{request.user.username} sent a message about booking #{booking.id}."
            ),
            related_booking=booking,
            target_url=f"/?messages={booking.id}",
        )
        return Response(
            BookingMessageSerializer(instance, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class BookingMessageReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        message = get_object_or_404(
            BookingMessage,
            pk=pk,
            recipient=request.user,
        )
        if not message.is_read:
            message.is_read = True
            message.save(update_fields=["is_read", "updated_at"])
        Notification.objects.filter(
            user=request.user,
            related_booking=message.booking,
            notification_type="message",
            is_read=False,
        ).update(is_read=True, read_at=timezone.now())
        return Response({"status": "message marked as read"})


class BookingMessageReplySettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, booking_id):
        if not _is_admin(request.user):
            raise PermissionDenied("Only administrators can change reply settings.")

        booking = get_object_or_404(Booking, pk=booking_id)
        enabled = request.data.get("guest_replies_enabled")
        if not isinstance(enabled, bool):
            raise ValidationError({
                "guest_replies_enabled": "Expected a boolean value."
            })

        booking.guest_replies_enabled = enabled
        booking.save(update_fields=["guest_replies_enabled"])
        return Response({"guest_replies_enabled": booking.guest_replies_enabled})

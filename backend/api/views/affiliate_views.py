import base64
from decimal import Decimal

import qrcode
from django.db import IntegrityError, transaction
from django.db.models import (
    Case,
    Count,
    DecimalField,
    ExpressionWrapper,
    F,
    Q,
    Sum,
    Value,
    When,
)
from django.shortcuts import get_object_or_404
from django.utils import timezone
from qrcode.image.svg import SvgPathImage
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from billing.models import BillItem
from ..models import (
    ATTENDANCE_ROLES,
    AffiliateAssignment,
    AffiliateMessage,
    EmployeeAttendance,
    EmployeeQRCode,
    Notification,
    User,
)
from ..serializers.affiliate_serializers import (
    AffiliateAssignmentSerializer,
    AffiliateMessageSerializer,
    EmployeeAttendanceSerializer,
)


class IsMainAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (
                request.user.is_staff
                or request.user.is_superuser
                or request.user.role == "admin"
            )
        )


def _require_affiliate(user):
    if user.role != "affiliate" or not user.affiliate_id:
        raise PermissionDenied("An affiliate account is required.")
    return user.affiliate_id


def _commission_expression():
    amount_field = DecimalField(max_digits=12, decimal_places=2)
    percentage_amount = ExpressionWrapper(
        F("final_amount") * F("affiliate_commission_rate") / Value(Decimal("100")),
        output_field=amount_field,
    )
    return Case(
        When(affiliate_commission_type="full_amount", then=F("final_amount")),
        When(affiliate_commission_type="percentage", then=percentage_amount),
        default=Value(Decimal("0.00")),
        output_field=amount_field,
    )


def _billing_summary(affiliate_id):
    items = BillItem.objects.filter(
        affiliate_id=affiliate_id,
    )
    totals = items.aggregate(
        commission_total=Sum(_commission_expression()),
        item_count=Count("id"),
        bill_count=Count("bill_id", distinct=True),
    )
    by_status = list(
        items.values("bill__status")
        .annotate(
            commission_total=Sum(_commission_expression()),
            item_count=Count("id"),
        )
        .order_by("bill__status")
    )
    return {
        "commission_total": totals["commission_total"] or Decimal("0.00"),
        "item_count": totals["item_count"],
        "bill_count": totals["bill_count"],
        "by_bill_status": by_status,
    }


class AdminAffiliateAssignmentListCreateView(generics.ListCreateAPIView):
    serializer_class = AffiliateAssignmentSerializer
    permission_classes = [IsMainAdmin]
    queryset = AffiliateAssignment.objects.select_related("affiliate").prefetch_related(
        "employees",
        "station_staff",
    )


class AdminAffiliateAssignmentDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = AffiliateAssignmentSerializer
    permission_classes = [IsMainAdmin]
    queryset = AffiliateAssignment.objects.select_related("affiliate").prefetch_related(
        "employees",
        "station_staff",
    )


class MyAttendanceQRCodeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role not in ATTENDANCE_ROLES or not request.user.affiliate_id:
            raise PermissionDenied("Attendance QR codes are only available to affiliate employees.")

        qr_record, _ = EmployeeQRCode.objects.get_or_create(employee=request.user)
        qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=4)
        qr.add_data(qr_record.code)
        qr.make(fit=True)
        svg = qr.make_image(image_factory=SvgPathImage).to_string()
        if isinstance(svg, str):
            svg = svg.encode("utf-8")
        data_uri = "data:image/svg+xml;base64," + base64.b64encode(svg).decode("ascii")
        return Response({
            "employee": request.user.username,
            "code": qr_record.code,
            "qr_data_uri": data_uri,
        })


class StationAffiliateAssignmentsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "station_staff":
            raise PermissionDenied("Only station staff can view scan assignments.")
        assignments = AffiliateAssignment.objects.filter(
            station_staff=request.user,
            is_active=True,
            affiliate__is_active=True,
        ).select_related("affiliate").prefetch_related("employees")
        return Response(
            AffiliateAssignmentSerializer(assignments, many=True).data
        )


class StationEmployeeAttendanceScanView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if request.user.role != "station_staff":
            raise PermissionDenied("Only station staff can scan employee attendance.")

        assignment = get_object_or_404(
            AffiliateAssignment.objects.select_for_update(),
            pk=request.data.get("assignment"),
            station_staff=request.user,
            is_active=True,
            affiliate__is_active=True,
        )
        code = request.data.get("code")
        action = request.data.get("action")
        if action not in {"in", "out"}:
            raise ValidationError({"action": "Choose 'in' or 'out'."})
        if not code:
            raise ValidationError({"code": "An employee QR code is required."})

        qr_record = EmployeeQRCode.objects.select_related("employee").filter(
            code=code,
            employee__is_active=True,
            employee__is_archived=False,
            employee__role__in=ATTENDANCE_ROLES,
            employee__affiliate_id=assignment.affiliate_id,
        ).first()
        if not qr_record:
            raise ValidationError({"code": "Invalid employee QR code."})

        employee = qr_record.employee
        if not assignment.employees.filter(pk=employee.pk).exists():
            raise PermissionDenied(
                "This employee is not assigned to the selected assignment."
            )

        today = timezone.localdate()
        if action == "in":
            if EmployeeAttendance.objects.filter(
                assignment=assignment,
                employee=employee,
                work_date=today,
            ).exists():
                raise ValidationError({
                    "attendance": "This employee already has an attendance record for this assignment today."
                })
            try:
                record = EmployeeAttendance.objects.create(
                    assignment=assignment,
                    employee=employee,
                    work_date=today,
                    checked_in_at=timezone.now(),
                    checked_in_by=request.user,
                )
            except IntegrityError as error:
                raise ValidationError({
                    "attendance": "This employee has already been checked in today."
                }) from error
        else:
            record = EmployeeAttendance.objects.select_for_update().filter(
                assignment=assignment,
                employee=employee,
                work_date=today,
                checked_out_at__isnull=True,
            ).first()
            if not record:
                raise ValidationError({
                    "attendance": "No open check-in was found for this employee today."
                })
            record.checked_out_at = timezone.now()
            record.checked_out_by = request.user
            record.save(update_fields=["checked_out_at", "checked_out_by", "updated_at"])

        return Response(
            {
                **EmployeeAttendanceSerializer(record).data,
                "action": action,
            },
            status=status.HTTP_200_OK,
        )


class AffiliateDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        affiliate_id = _require_affiliate(request.user)
        today = timezone.localdate()
        return Response({
            "affiliate_name": request.user.affiliate.name,
            "employee_count": User.objects.filter(
                affiliate_id=affiliate_id,
                role__in=ATTENDANCE_ROLES,
            ).exclude(role="affiliate").count(),
            "assignment_count": AffiliateAssignment.objects.filter(
                affiliate_id=affiliate_id,
                is_active=True,
            ).count(),
            "attendance_today_count": EmployeeAttendance.objects.filter(
                assignment__affiliate_id=affiliate_id,
                work_date=today,
            ).count(),
            "billing": _billing_summary(affiliate_id),
        })


class AffiliateAttendanceView(generics.ListAPIView):
    serializer_class = EmployeeAttendanceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        affiliate_id = _require_affiliate(self.request.user)
        queryset = EmployeeAttendance.objects.filter(
            assignment__affiliate_id=affiliate_id,
        ).select_related(
            "employee",
            "assignment",
            "checked_in_by",
            "checked_out_by",
        )
        start = self.request.query_params.get("start")
        end = self.request.query_params.get("end")
        if start:
            queryset = queryset.filter(work_date__gte=start)
        if end:
            queryset = queryset.filter(work_date__lte=end)
        return queryset


class AffiliateBillingSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(_billing_summary(_require_affiliate(request.user)))


def _is_admin(user):
    return user.is_staff or user.is_superuser or user.role == "admin"


def _message_target(user, message_id):
    if _is_admin(user):
        path = "/affiliate-messages/"
    elif user.role == "affiliate":
        path = "/affiliate/messages/"
    elif user.role == "staff":
        path = "/staff/messages/"
    else:
        path = "/messages/"
    return f"{path}?message={message_id}"


def _allowed_message_contacts(user):
    if _is_admin(user):
        return User.objects.filter(
            role__in=ATTENDANCE_ROLES,
            affiliate__isnull=False,
            is_active=True,
            is_archived=False,
        ).select_related("affiliate")

    if user.role not in ATTENDANCE_ROLES or not user.affiliate_id:
        raise PermissionDenied("An affiliate employee account is required.")

    employees = User.objects.filter(
        affiliate_id=user.affiliate_id,
        role__in=ATTENDANCE_ROLES,
        is_active=True,
        is_archived=False,
    )
    if user.role == "affiliate":
        contacts = employees.exclude(pk=user.pk)
    else:
        contacts = employees.filter(role="affiliate")
    admins = User.objects.filter(
        Q(role="admin") | Q(is_staff=True) | Q(is_superuser=True),
        is_active=True,
        is_archived=False,
    )
    return (contacts | admins).distinct().select_related("affiliate")


class AffiliateMessageContactsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        contacts = _allowed_message_contacts(request.user)
        return Response([
            {
                "id": user.id,
                "username": user.username,
                "role": user.role,
                "affiliate": user.affiliate_id,
                "affiliate_name": user.affiliate.name if user.affiliate_id else "",
            }
            for user in contacts.order_by("username")
        ])


class AffiliateMessageListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _allowed_message_contacts(request.user)
        messages = AffiliateMessage.objects.filter(
            Q(sender=request.user) | Q(recipient=request.user)
        ).select_related("sender", "recipient")
        return Response(
            AffiliateMessageSerializer(messages, many=True).data
        )

    def post(self, request):
        recipient = get_object_or_404(
            User.objects.select_related("affiliate"),
            pk=request.data.get("recipient"),
            is_active=True,
            is_archived=False,
        )
        message = str(request.data.get("message", "")).strip()
        if not message or len(message) > 4000:
            raise ValidationError({
                "message": "Enter a message of 1 to 4000 characters."
            })
        contacts = _allowed_message_contacts(request.user)
        if not contacts.filter(pk=recipient.pk).exists():
            raise PermissionDenied(
                "You can only message the main admin or people in your affiliate."
            )

        instance = AffiliateMessage.objects.create(
            sender=request.user,
            recipient=recipient,
            message=message,
        )
        Notification.objects.create(
            user=recipient,
            notification_type="message",
            title="New affiliate message",
            message=f"{request.user.username} sent you a message.",
            target_url=_message_target(recipient, instance.pk),
        )
        return Response(
            AffiliateMessageSerializer(instance).data,
            status=status.HTTP_201_CREATED,
        )


class AffiliateMessageReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        _allowed_message_contacts(request.user)
        message = get_object_or_404(
            AffiliateMessage,
            pk=pk,
            recipient=request.user,
        )
        if not message.is_read:
            message.is_read = True
            message.save(update_fields=["is_read", "updated_at"])
        Notification.objects.filter(
            user=request.user,
            notification_type="message",
            is_read=False,
            target_url__endswith=f"message={pk}",
        ).update(is_read=True, read_at=timezone.now())
        return Response({"status": "message marked as read"})

import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from .core import BaseModel


ATTENDANCE_ROLES = (
    "affiliate",
    "tour_guide",
    "staff",
    "station_staff",
    "driver",
    "ranger",
)


class AffiliateAssignment(BaseModel):
    affiliate = models.ForeignKey(
        "billing.Affiliate",
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    name = models.CharField(max_length=150)
    employees = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name="affiliate_assignments",
        limit_choices_to={"role__in": ATTENDANCE_ROLES},
        blank=True,
    )
    station_staff = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name="station_staff_assignments",
        limit_choices_to={"role": "station_staff"},
        blank=True,
    )

    def clean(self):
        super().clean()
        if not self.affiliate_id or not self.pk:
            return

        invalid_employees = self.employees.exclude(
            role__in=ATTENDANCE_ROLES,
            affiliate_id=self.affiliate_id,
        )
        if invalid_employees.exists():
            raise ValidationError({
                "employees": "Employees must belong to this affiliate and have an attendance-enabled role."
            })

        if self.station_staff.exclude(role="station_staff").exists():
            raise ValidationError({
                "station_staff": "Only station staff can be assigned as attendance scanners."
            })

    def __str__(self):
        return f"{self.name} ({self.affiliate.name})"


class EmployeeQRCode(BaseModel):
    employee = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="attendance_qr",
    )
    code = models.CharField(max_length=64, unique=True, editable=False)

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = uuid.uuid4().hex
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Attendance QR for {self.employee.username}"


class EmployeeAttendance(BaseModel):
    assignment = models.ForeignKey(
        AffiliateAssignment,
        on_delete=models.CASCADE,
        related_name="attendance_records",
    )
    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="affiliate_attendance",
    )
    work_date = models.DateField(default=timezone.localdate)
    checked_in_at = models.DateTimeField(default=timezone.now)
    checked_in_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="attendance_check_ins",
    )
    checked_out_at = models.DateTimeField(null=True, blank=True)
    checked_out_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_check_outs",
    )

    class Meta:
        ordering = ["-work_date", "-checked_in_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["assignment", "employee", "work_date"],
                name="unique_assignment_employee_workday",
            )
        ]

    def clean(self):
        super().clean()
        if self.assignment_id and self.employee_id:
            if self.employee.affiliate_id != self.assignment.affiliate_id:
                raise ValidationError(
                    "Attendance employee must belong to the assignment affiliate."
                )
            if not self.assignment.employees.filter(pk=self.employee_id).exists():
                raise ValidationError(
                    "Employee is not assigned to this attendance assignment."
                )

    def __str__(self):
        return f"{self.employee.username}: {self.work_date}"


class AffiliateMessage(BaseModel):
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_affiliate_messages",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_affiliate_messages",
    )
    message = models.TextField()
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"Affiliate message {self.pk}: {self.sender_id} -> {self.recipient_id}"

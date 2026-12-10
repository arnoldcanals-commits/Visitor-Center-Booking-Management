from rest_framework import serializers

from ..models import (
    ATTENDANCE_ROLES,
    AffiliateAssignment,
    AffiliateMessage,
    EmployeeAttendance,
    User,
)


class AffiliateAssignmentSerializer(serializers.ModelSerializer):
    affiliate_name = serializers.CharField(source="affiliate.name", read_only=True)
    employee_names = serializers.SerializerMethodField()
    station_staff_names = serializers.SerializerMethodField()

    class Meta:
        model = AffiliateAssignment
        fields = [
            "id",
            "name",
            "affiliate",
            "affiliate_name",
            "employees",
            "employee_names",
            "station_staff",
            "station_staff_names",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "affiliate_name",
            "employee_names",
            "station_staff_names",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        affiliate = attrs.get("affiliate", getattr(self.instance, "affiliate", None))
        employees = attrs.get(
            "employees",
            self.instance.employees.all() if self.instance else [],
        )
        station_staff = attrs.get(
            "station_staff",
            self.instance.station_staff.all() if self.instance else [],
        )

        invalid_employees = [
            employee.username
            for employee in employees
            if employee.role not in ATTENDANCE_ROLES
            or employee.affiliate_id != getattr(affiliate, "id", None)
        ]
        if invalid_employees:
            raise serializers.ValidationError({
                "employees": "Choose attendance-enabled employees linked to this affiliate."
            })

        if any(user.role != "station_staff" for user in station_staff):
            raise serializers.ValidationError({
                "station_staff": "Only station staff can be assigned as scanners."
            })
        return attrs

    def get_employee_names(self, obj):
        return [employee.username for employee in obj.employees.all()]

    def get_station_staff_names(self, obj):
        return [user.username for user in obj.station_staff.all()]


class EmployeeAttendanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    assignment_name = serializers.CharField(source="assignment.name", read_only=True)
    checked_in_by_name = serializers.CharField(
        source="checked_in_by.username",
        read_only=True,
        allow_null=True,
    )
    checked_out_by_name = serializers.CharField(
        source="checked_out_by.username",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = EmployeeAttendance
        fields = [
            "id",
            "employee",
            "employee_name",
            "assignment",
            "assignment_name",
            "work_date",
            "checked_in_at",
            "checked_in_by_name",
            "checked_out_at",
            "checked_out_by_name",
        ]
        read_only_fields = fields

    def get_employee_name(self, obj):
        return obj.employee.get_full_name() or obj.employee.username


class AffiliateMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.username", read_only=True)
    sender_role = serializers.CharField(source="sender.role", read_only=True)
    recipient_name = serializers.CharField(source="recipient.username", read_only=True)
    recipient_role = serializers.CharField(source="recipient.role", read_only=True)

    class Meta:
        model = AffiliateMessage
        fields = [
            "id",
            "sender",
            "sender_name",
            "sender_role",
            "recipient",
            "recipient_name",
            "recipient_role",
            "message",
            "is_read",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "sender",
            "sender_name",
            "sender_role",
            "recipient_name",
            "recipient_role",
            "is_read",
            "created_at",
        ]

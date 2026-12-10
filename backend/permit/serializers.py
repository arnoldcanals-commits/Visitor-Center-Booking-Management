from rest_framework import serializers
from .models import Permit, PermitTemplate
from api.models import Guest  # adjust import path to match your app

class GuestMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Guest
        fields = ["id", "full_name", "age", "gender", "local"]


class PermitSerializer(serializers.ModelSerializer):
    guests = GuestMiniSerializer(many=True, read_only=True)
    template_name = serializers.CharField(source="template.name", read_only=True)
    booking_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Permit
        fields = [
            "id", "booking_id", "template_name", "guests", "status",
            "generated_pdf", "signed_pdf",
            "fee_amount", "payment_reference", "paid_at",
            "signed_at", "signed_by", "created_at",
        ]
        read_only_fields = [
            "status", "generated_pdf", "signed_pdf", "paid_at", "signed_at", "created_at"
        ]


class CreatePermitSerializer(serializers.Serializer):
    guest_ids = serializers.ListField(child=serializers.IntegerField(), min_length=1)


class UploadSignedPermitSerializer(serializers.Serializer):
    signed_pdf = serializers.FileField()
    signed_by = serializers.CharField(max_length=255)

    def validate_signed_pdf(self, value):
        if not value.name.lower().endswith(".pdf"):
            raise serializers.ValidationError("Upload a PDF file.")
        if b"%PDF-" not in value.read(1024):
            raise serializers.ValidationError("The uploaded file is not a valid PDF.")
        value.seek(0)
        return value


class PermitTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = PermitTemplate
        fields = ["id", "name", "file", "is_active", "created_at"]
        read_only_fields = ["created_at"]
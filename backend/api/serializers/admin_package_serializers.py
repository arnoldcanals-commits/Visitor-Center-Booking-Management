import json

from django.db import transaction
from rest_framework import serializers

from ..models import TourPackage, TourPackageImage


class TourPackageImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = TourPackageImage
        fields = ["id", "package", "image", "is_main"]
        read_only_fields = ["id", "package", "image"]


class TourPackageListSerializer(serializers.ModelSerializer):
    """
    Lightweight: used for the paginated list. No `description` (can be large rich text)
    and only the main image instead of the whole gallery.

    The view must prefetch main images into `main_images` and annotate `image_count`
    (see TourPackageViewSet.get_queryset).
    """

    main_image = serializers.SerializerMethodField()
    image_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = TourPackage
        fields = [
            "id", "name", "short_description", "digest", "base_price",
            "requires_permit", "is_active", "is_archived", "created_at",
            "main_image", "image_count",
        ]
        read_only_fields = fields

    def get_main_image(self, obj):
        mains = getattr(obj, "main_images", None)
        if not mains:
            return None
        return TourPackageImageSerializer(mains[0], context=self.context).data


class TourPackageSerializer(serializers.ModelSerializer):
    """Full serializer: retrieve / create / update. Includes the whole gallery."""

    images = TourPackageImageSerializer(many=True, read_only=True)
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=False,
        allow_empty=True,
    )

    class Meta:
        model = TourPackage
        fields = [
            "id", "name", "short_description", "digest", "description",
            "base_price", "requires_permit", "is_active", "is_archived",
            "created_at", "images", "uploaded_images",
        ]
        read_only_fields = ["id", "created_at", "images"]

    def _add_images(self, package, files):
        if not files:
            return
        has_main = package.images.filter(is_main=True).exists()
        for index, image_file in enumerate(files):
            TourPackageImage.objects.create(
                package=package,
                image=image_file,
                is_main=not has_main and index == 0,
            )

    @transaction.atomic
    def create(self, validated_data):
        files = validated_data.pop("uploaded_images", [])
        package = super().create(validated_data)
        self._add_images(package, files)
        return package

    @transaction.atomic
    def update(self, instance, validated_data):
        files = validated_data.pop("uploaded_images", [])
        package = super().update(instance, validated_data)
        self._add_images(package, files)
        return package

from django.db import transaction
from rest_framework import serializers

from ..models import Activity, TourPackage, TourPackageImage
from permit.models import PermitTemplate


class AdminTourPackageImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = TourPackageImage
        fields = ["id", "package", "image", "is_main"]
        read_only_fields = ["id", "package", "image"]


class AdminTourPackageListSerializer(serializers.ModelSerializer):
    """
    Lightweight: used for the paginated list. No `description` (can be large rich text)
    and only the main image instead of the whole gallery.

    The view must prefetch main images into `main_images` and annotate `image_count`
    (see TourPackageViewSet.get_queryset).
    """

    main_image = serializers.SerializerMethodField()
    image_count = serializers.IntegerField(read_only=True, default=0)
    activity_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = TourPackage
        fields = [
            "id", "name", "short_description", "digest", "base_price",
            "requires_permit", "requires_tour_guide", "is_active",
            "is_archived", "created_at",
            "main_image", "image_count", "activity_count",
        ]
        read_only_fields = fields

    def get_main_image(self, obj):
        mains = getattr(obj, "main_images", None)
        if not mains:
            return None
        return TourPackageImageSerializer(mains[0], context=self.context).data


class AdminTourPackageSerializer(serializers.ModelSerializer):
    """Full serializer: retrieve / create / update. Includes the whole gallery."""

    images = TourPackageImageSerializer(many=True, read_only=True)
    permit_templates = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=PermitTemplate.objects.all(),
        required=False,
    )
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=False,
        allow_empty=True,
    )

    class Meta:
        model = TourPackage
        fields = [
            "id", "name", "short_description", "digest", "description",
            "base_price", "requires_permit", "requires_tour_guide",
            "permit_templates", "is_active", "is_archived",
            "created_at", "images", "uploaded_images",
        ]
        read_only_fields = ["id", "created_at", "images"]

    def validate(self, attrs):
        requires_permit = attrs.get(
            "requires_permit",
            getattr(self.instance, "requires_permit", False),
        )
        permit_templates = attrs.get("permit_templates")
        if permit_templates is None and self.instance:
            permit_templates = list(self.instance.permit_templates.all())
        if (
            requires_permit
            and not permit_templates
        ):
            raise serializers.ValidationError({
                "permit_templates": "Select at least one permit template."
            })
        return attrs

    def to_internal_value(self, data):
        if "permit_templates" in data and isinstance(data.get("permit_templates"), str):
            try:
                permit_templates = json.loads(data.get("permit_templates"))
                data = data.copy()
                if hasattr(data, "setlist"):
                    data.setlist("permit_templates", permit_templates)
                else:
                    data["permit_templates"] = permit_templates
            except json.JSONDecodeError as error:
                raise serializers.ValidationError({
                    "permit_templates": "Expected a JSON array of template IDs."
                }) from error
        return super().to_internal_value(data)

    def _add_images(self, package, files):
        if not files:
            return
        has_main = package.images.filter(is_main=True).exists()
        for index, image_file in enumerate(files):
            TourPackageImage.objects.create(
                package=package,
                image=image_file,
                is_main=not has_main and index == 0,
            )

    @transaction.atomic
    def create(self, validated_data):
        files = validated_data.pop("uploaded_images", [])
        package = super().create(validated_data)
        self._add_images(package, files)
        return package

    @transaction.atomic
    def update(self, instance, validated_data):
        files = validated_data.pop("uploaded_images", [])
        package = super().update(instance, validated_data)
        self._add_images(package, files)
        return package


class AdminActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = ["id", "package", "name", "description", "extra_price", "is_active"]
        read_only_fields = ["id"]
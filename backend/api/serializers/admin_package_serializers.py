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

from billing.models import Affiliate, FeeType, PackageBillItem
from ..models import Activity, TourPackage, TourPackageImage
from permit.models import PermitTemplate
from billing.services.package_digest import package_digest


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
    digest = serializers.SerializerMethodField()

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

    def get_digest(self, obj):
        return package_digest(obj)


class AdminPackageBillItemSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    fee_type = serializers.PrimaryKeyRelatedField(queryset=FeeType.objects.all())
    fee_type_name = serializers.CharField(source="fee_type.name", read_only=True)
    affiliate = serializers.PrimaryKeyRelatedField(
        queryset=Affiliate.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = PackageBillItem
        fields = [
            "id",
            "fee_type",
            "fee_type_name",
            "base_amount",
            "discount_amount",
            "billing_scope",
            "affiliate",
        ]

    def validate(self, attrs):
        base_amount = attrs.get(
            "base_amount",
            getattr(self.instance, "base_amount", None),
        )
        discount_amount = attrs.get(
            "discount_amount",
            getattr(self.instance, "discount_amount", 0),
        )
        if base_amount is not None and discount_amount > base_amount:
            raise serializers.ValidationError({
                "discount_amount": "Discount cannot exceed the item amount."
            })
        return attrs


class AdminTourPackageSerializer(serializers.ModelSerializer):
    """Full serializer: retrieve / create / update. Includes the whole gallery."""

    images = TourPackageImageSerializer(many=True, read_only=True)
    digest = serializers.SerializerMethodField()
    package_bill_items = AdminPackageBillItemSerializer(many=True, required=False)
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
            "package_bill_items",
        ]
        read_only_fields = ["id", "created_at", "images", "digest"]

    def get_digest(self, obj):
        return package_digest(obj)

    def validate(self, attrs):
        requires_permit = attrs.get(
            "requires_permit",
            getattr(self.instance, "requires_permit", False),
        )
        permit_templates = attrs.get("permit_templates")
        package_bill_items = attrs.get("package_bill_items")
        if permit_templates is None and self.instance:
            permit_templates = list(self.instance.permit_templates.all())
        if (
            requires_permit
            and not permit_templates
        ):
            raise serializers.ValidationError({
                "permit_templates": "Select at least one permit template."
            })
        if package_bill_items is not None:
            fee_type_ids = [item["fee_type"].id for item in package_bill_items]
            if len(fee_type_ids) != len(set(fee_type_ids)):
                raise serializers.ValidationError({
                    "package_bill_items": "A fee type can only be attached once."
                })

            existing_ids = (
                set(self.instance.package_bill_items.values_list("id", flat=True))
                if self.instance
                else set()
            )
            item_ids = [item["id"] for item in package_bill_items if "id" in item]
            if len(item_ids) != len(set(item_ids)) or any(
                item_id not in existing_ids for item_id in item_ids
            ):
                raise serializers.ValidationError({
                    "package_bill_items": "Package bill item IDs must belong to this package and be unique."
                })
            if not self.instance and item_ids:
                raise serializers.ValidationError({
                    "package_bill_items": "New packages cannot reuse existing bill item IDs."
                })
        return attrs

    def to_internal_value(self, data):
        parsed_fields = {}
        for field in ("permit_templates", "package_bill_items"):
            value = data.get(field) if field in data else None
            if isinstance(value, str):
                try:
                    parsed_fields[field] = json.loads(value)
                except json.JSONDecodeError as error:
                    raise serializers.ValidationError({
                        field: "Expected a JSON array."
                    }) from error

        if parsed_fields:
            if hasattr(data, "getlist"):
                mutable_data = {}
                for key in data.keys():
                    values = data.getlist(key)
                    mutable_data[key] = (
                        values
                        if key == "uploaded_images" or len(values) != 1
                        else values[0]
                    )
            else:
                mutable_data = data.copy()
            mutable_data.update(parsed_fields)
            data = mutable_data
        return super().to_internal_value(data)

    def _save_package_bill_items(self, package, item_data):
        existing_items = {
            item.id: item for item in package.package_bill_items.all()
        }
        retained_ids = set()
        for data in item_data:
            item_id = data.pop("id", None)
            if item_id:
                item = existing_items[item_id]
                for field, value in data.items():
                    setattr(item, field, value)
                item.save()
                retained_ids.add(item_id)
            else:
                item = PackageBillItem.objects.create(package=package, **data)
                retained_ids.add(item.id)

        for item_id, item in existing_items.items():
            if item_id not in retained_ids:
                item.delete()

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
        package_bill_items = validated_data.pop("package_bill_items", [])
        package = super().create(validated_data)
        self._add_images(package, files)
        self._save_package_bill_items(package, package_bill_items)
        return package

    @transaction.atomic
    def update(self, instance, validated_data):
        files = validated_data.pop("uploaded_images", [])
        package_bill_items = validated_data.pop("package_bill_items", None)
        package = super().update(instance, validated_data)
        self._add_images(package, files)
        if package_bill_items is not None:
            self._save_package_bill_items(package, package_bill_items)
        return package


class AdminActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = [
            "id",
            "package",
            "name",
            "description",
            "extra_price",
            "discount_amount",
            "affiliate",
            "is_active",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        price = attrs.get("extra_price", getattr(self.instance, "extra_price", 0))
        discount = attrs.get(
            "discount_amount",
            getattr(self.instance, "discount_amount", 0),
        )
        if discount > price:
            raise serializers.ValidationError({
                "discount_amount": "Discount cannot exceed the activity price."
            })
        return attrs
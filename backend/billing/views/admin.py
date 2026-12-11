# billing/views/admin.py
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAdminUser
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from billing.models import (
    BillTemplate,
    FeeType,
    PaymentMethod,
    Affiliate,
    Bill,
    BillItem,
)
from billing.serializers.admin import (
    AdminBillTemplateSerializer,
    AdminFeeTypeSerializer,
    AdminPaymentMethodSerializer,
    AdminAffiliateSerializer,
    AdminBillSerializer,
    AdminBillItemSerializer,
)


# =====================================================
# BASE MIXIN
# =====================================================
class AdminRequestMixin:
    def get_serializer_context(self):
        return {"request": self.request}


# =====================================================
# BILL TEMPLATES
# =====================================================
class AdminBillTemplateListCreateView(AdminRequestMixin, generics.ListCreateAPIView):
    queryset = BillTemplate.objects.all()
    serializer_class = AdminBillTemplateSerializer
    permission_classes = [IsAdminUser]


class AdminBillTemplateDetailView(AdminRequestMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = BillTemplate.objects.all()
    serializer_class = AdminBillTemplateSerializer
    permission_classes = [IsAdminUser]


# =====================================================
# FEE TYPES
# =====================================================
class AdminFeeTypeListCreateView(AdminRequestMixin, generics.ListCreateAPIView):
    queryset = FeeType.objects.all()
    serializer_class = AdminFeeTypeSerializer
    permission_classes = [IsAdminUser]


class AdminFeeTypeDetailView(AdminRequestMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = FeeType.objects.all()
    serializer_class = AdminFeeTypeSerializer
    permission_classes = [IsAdminUser]


class AdminPaymentMethodListCreateView(AdminRequestMixin, generics.ListCreateAPIView):
    queryset = PaymentMethod.objects.all().order_by("name")
    serializer_class = AdminPaymentMethodSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]


class AdminPaymentMethodDetailView(AdminRequestMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = PaymentMethod.objects.all()
    serializer_class = AdminPaymentMethodSerializer
    permission_classes = [IsAdminUser]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def perform_destroy(self, instance):
        if instance.name.strip().casefold() == "walk-in":
            raise PermissionDenied("The default Walk-in payment method cannot be deleted.")
        instance.delete()


# =====================================================
# AFFILIATES
# =====================================================
class AdminAffiliateListCreateView(AdminRequestMixin, generics.ListCreateAPIView):
    queryset = Affiliate.objects.all().order_by("name")
    serializer_class = AdminAffiliateSerializer
    permission_classes = [IsAdminUser]


class AdminAffiliateDetailView(AdminRequestMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = Affiliate.objects.all()
    serializer_class = AdminAffiliateSerializer
    permission_classes = [IsAdminUser]


# =====================================================
# BILLS
# =====================================================
class AdminBillListView(AdminRequestMixin, generics.ListAPIView):
    queryset = Bill.objects.select_related("booking", "template").prefetch_related("items")
    serializer_class = AdminBillSerializer
    permission_classes = [IsAdminUser]


class AdminBillDetailView(AdminRequestMixin, generics.RetrieveAPIView):
    queryset = Bill.objects.select_related("booking", "template").prefetch_related("items")
    serializer_class = AdminBillSerializer
    permission_classes = [IsAdminUser]


class AdminBillUpdateView(AdminRequestMixin, generics.UpdateAPIView):
    queryset = Bill.objects.all()
    serializer_class = AdminBillSerializer
    permission_classes = [IsAdminUser]

    def perform_update(self, serializer):
        serializer.save(
            template=serializer.validated_data.get("template"),
            transaction_number=serializer.validated_data.get("transaction_number"),
            transaction_image=serializer.validated_data.get("transaction_image"),
        )



# =====================================================
# BILL ITEMS
# =====================================================
class AdminBillItemListCreateView(AdminRequestMixin, generics.ListCreateAPIView):
    queryset = BillItem.objects.select_related(
        "bill",
        "booking_guest__guest",
        "fee_type",
        "activity",
        "package_bill_item__fee_type",
        "affiliate",
    )
    serializer_class = AdminBillItemSerializer
    permission_classes = [IsAdminUser]


class AdminBillItemDetailView(AdminRequestMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = BillItem.objects.select_related(
        "bill",
        "booking_guest__guest",
        "fee_type",
        "activity",
        "package_bill_item__fee_type",
        "affiliate",
    )
    serializer_class = AdminBillItemSerializer
    permission_classes = [IsAdminUser]

    def perform_update(self, serializer):
        previous_bill = serializer.instance.bill
        item = serializer.save()
        previous_bill.recalculate_total()
        if item.bill_id != previous_bill.id:
            item.bill.recalculate_total()

    def perform_destroy(self, instance):
        bill = instance.bill
        instance.delete()
        bill.recalculate_total()

from rest_framework import generics, viewsets, permissions
from rest_framework.permissions import AllowAny
from ..models import FeeType, PaymentMethod
from ..serializers import FeeTypeSerializer
from ..serializers.admin import AdminPaymentMethodSerializer


class PaymentMethodListView(generics.ListAPIView):
    queryset = PaymentMethod.objects.filter(
        is_active=True,
        is_archived=False,
    ).order_by("name")
    serializer_class = AdminPaymentMethodSerializer
    permission_classes = [AllowAny]


class FeeTypeViewSet(viewsets.ModelViewSet):
    queryset = FeeType.objects.all().order_by("-id")
    serializer_class = FeeTypeSerializer
    permission_classes = [permissions.IsAuthenticated]  # adjust if needed

from rest_framework import viewsets, permissions
from ..models import BillItem
from ..serializers import BillItemSerializer


class BillItemViewSet(viewsets.ModelViewSet):
    queryset = BillItem.objects.select_related(
        "bill", "fee_type", "booking_guest"
    ).all().order_by("-id")

    serializer_class = BillItemSerializer
    permission_classes = [permissions.IsAuthenticated]
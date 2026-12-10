from rest_framework import generics, viewsets
from rest_framework.permissions import AllowAny
from rest_framework.permissions import BasePermission
from ..models import FeeType, PaymentMethod
from ..serializers import FeeTypeSerializer
from ..serializers.admin import AdminPaymentMethodSerializer


class IsBookingStaff(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in {"staff", "admin"}
        )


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
    permission_classes = [IsBookingStaff]

from rest_framework import viewsets, permissions
from ..models import BillItem
from ..serializers import BillItemSerializer


class BillItemViewSet(viewsets.ModelViewSet):
    queryset = BillItem.objects.select_related(
        "bill", "fee_type", "booking_guest"
    ).all().order_by("-id")

    serializer_class = BillItemSerializer
    permission_classes = [IsBookingStaff]
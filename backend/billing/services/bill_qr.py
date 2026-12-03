import os

from django.core.files.base import ContentFile
from billing.models import PaymentMethod


def apply_payment_method_qr(bill):
    payment_method = PaymentMethod.objects.filter(
        name__iexact=bill.payment_method
    ).first()
    had_qr_code = bool(bill.qr_code)

    if had_qr_code:
        bill.qr_code.delete(save=False)

    if not payment_method or not payment_method.qr_code:
        return had_qr_code

    payment_method.qr_code.open("rb")
    try:
        filename = f"{bill.reference_no}_{os.path.basename(payment_method.qr_code.name)}"
        bill.qr_code.save(
            filename,
            ContentFile(payment_method.qr_code.read()),
            save=False,
        )
    finally:
        payment_method.qr_code.close()

    return True

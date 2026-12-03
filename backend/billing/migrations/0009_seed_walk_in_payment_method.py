from django.db import migrations


def seed_walk_in_and_sync_bill_methods(apps, schema_editor):
    PaymentMethod = apps.get_model("billing", "PaymentMethod")
    Bill = apps.get_model("billing", "Bill")

    PaymentMethod.objects.get_or_create(
        name="Walk-in",
        defaults={"is_active": True},
    )

    for bill in Bill.objects.select_related("booking").iterator():
        if bill.booking.payment_method:
            Bill.objects.filter(pk=bill.pk).update(
                payment_method=bill.booking.payment_method
            )


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0014_booking_payment_method_bookingguest_activities"),
        ("billing", "0008_paymentmethod_optional_qr_and_bill_payment_method"),
    ]

    operations = [
        migrations.RunPython(
            seed_walk_in_and_sync_bill_methods,
            migrations.RunPython.noop,
        ),
    ]

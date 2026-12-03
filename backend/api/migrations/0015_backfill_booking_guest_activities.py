from django.db import migrations


def assign_selected_activities_to_existing_guests(apps, schema_editor):
    BookingGuest = apps.get_model("api", "BookingGuest")
    for booking_guest in BookingGuest.objects.select_related("booking").iterator():
        booking_guest.activities.set(booking_guest.booking.selected_activities.all())


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0014_booking_payment_method_bookingguest_activities"),
    ]

    operations = [
        migrations.RunPython(
            assign_selected_activities_to_existing_guests,
            migrations.RunPython.noop,
        ),
    ]

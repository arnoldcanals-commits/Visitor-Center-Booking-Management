import billing.models
import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0007_paymentmethod"),
    ]

    operations = [
        migrations.AlterField(
            model_name="paymentmethod",
            name="qr_code",
            field=models.FileField(
                blank=True,
                upload_to=billing.models.payment_method_qr_filename,
                validators=[
                    django.core.validators.FileExtensionValidator(
                        ["png", "jpg", "jpeg", "webp"]
                    )
                ],
            ),
        ),
        migrations.AlterField(
            model_name="bill",
            name="payment_method",
            field=models.CharField(default="Walk-in", max_length=100),
        ),
    ]

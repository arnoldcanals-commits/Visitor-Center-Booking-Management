import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from .models import Permit, PermitTemplate


class UploadSignedPermitTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.admin = user_model.objects.create_user(
            email="permit-admin@example.com",
            username="permit-admin",
            password="test-password",
            is_staff=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

        template = PermitTemplate.objects.create(
            name="Test template",
            file="permit_templates/test.docx",
        )
        self.permit = Permit.objects.create(
            created_by=self.admin,
            template=template,
            status="generated",
            generated_pdf="permits/unsigned.pdf",
        )
        self.url = reverse("permit-signed-document", kwargs={"pk": self.permit.pk})

    def test_admin_can_upload_signed_pdf_without_replacing_generated_pdf(self):
        with tempfile.TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                response = self.client.post(
                    self.url,
                    {
                        "signed_pdf": SimpleUploadedFile(
                            "signed.pdf",
                            b"%PDF-1.4 signed permit",
                            content_type="application/pdf",
                        ),
                        "signed_by": "Signing Head",
                    },
                    format="multipart",
                )

                self.assertEqual(response.status_code, 200, response.data)
                self.permit.refresh_from_db()
                self.assertEqual(self.permit.status, "signed")
                self.assertEqual(self.permit.signed_by, "Signing Head")
                self.assertEqual(self.permit.generated_pdf.name, "permits/unsigned.pdf")
                self.assertTrue(self.permit.signed_pdf.name.startswith("permits/signed/"))
                self.assertTrue(self.permit.signed_pdf.storage.exists(self.permit.signed_pdf.name))

    def test_rejects_non_pdf_upload(self):
        response = self.client.post(
            self.url,
            {
                "signed_pdf": SimpleUploadedFile(
                    "signed.txt",
                    b"not a PDF",
                    content_type="text/plain",
                ),
                "signed_by": "Signing Head",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.permit.refresh_from_db()
        self.assertEqual(self.permit.status, "generated")
        self.assertFalse(self.permit.signed_pdf)

    def test_non_admin_cannot_upload_signed_document(self):
        user = get_user_model().objects.create_user(
            email="permit-user@example.com",
            username="permit-user",
            password="test-password",
        )
        self.client.force_authenticate(user=user)

        response = self.client.post(self.url, {}, format="multipart")

        self.assertEqual(response.status_code, 403)

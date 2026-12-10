from django.db import models
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator, MaxValueValidator, RegexValidator
from django.db.models import Avg
from django.contrib.contenttypes.models import ContentType
from django.contrib.contenttypes.fields import GenericForeignKey
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.apps import apps
from django.utils.text import slugify
import uuid
import os
from .core import *

# =====================================================
# SystemSetting
# =====================================================
class SystemSetting(BaseModel):
    key = models.CharField(max_length=100, unique=True)
    value = models.TextField()
   

    def __str__(self):
        return self.key

# =====================================================
# Reports
# =====================================================
class Report(BaseModel):
    REPORT_TYPE_CHOICES = [
        ("document", "Document"),
        ("financial", "Financial"),
        ("station", "Station"),
        ("travel", "Travel"),
        ("affiliate", "Affiliate"),
    ]

    title = models.CharField(max_length=255, blank=True, null=True)
    file = models.FileField(upload_to=random_filename, blank=True)
    report_type = models.CharField(
        max_length=20, choices=REPORT_TYPE_CHOICES, default="document"
    )
    data_snapshot = models.JSONField(null=True, blank=True)
 
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="generated_reports"
    )

    def __str__(self):
        return self.title or f"Report {self.id}"

# =====================================================
# Notifications
# =====================================================
class Notification(BaseModel):
    TYPE_CHOICES = [
        ("booking", "Booking"),
        ("permit", "Permit"),
        ("review", "Review"),
        ("message", "Message"),
        ("system", "System"),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")

    notification_type = models.CharField(max_length=20, choices=TYPE_CHOICES)
    title = models.CharField(max_length=200)
    message = models.TextField()

    related_booking = models.ForeignKey("Booking", on_delete=models.SET_NULL, null=True, blank=True)

    target_url = models.CharField(max_length=255, blank=True, null=True)

    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)

    def mark_as_read(self):
        self.is_read = True
        self.read_at = timezone.now()
        self.save(update_fields=["is_read", "read_at"])

    def __str__(self):
        return f"{self.user.email} - {self.title}"


class BookingMessage(BaseModel):
    booking = models.ForeignKey(
        "Booking",
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_booking_messages",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_booking_messages",
    )
    reply_to = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replies",
    )
    message = models.TextField()
    date_options = models.JSONField(default=list, blank=True)
    selected_date = models.DateField(null=True, blank=True)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"Message for booking {self.booking_id}"


# =====================================================
# Audit / Change Log
# =====================================================
# =====================================================
# AUDIT LOG (Auto Logging)
# =====================================================

class AuditLog(BaseModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    content_type = models.ForeignKey(ContentType, on_delete=models.CASCADE)
    object_id = models.CharField(max_length=255)
    content_object = GenericForeignKey("content_type", "object_id")

    action = models.CharField(max_length=50)
    changes = models.JSONField(blank=True, null=True)

   


class SiteConfiguration(BaseModel):
    """
    Stores global site settings like social links and 'About' text.
    """
    website_name = models.CharField(max_length=255, default="My Website")
    about_us = models.TextField(help_text="The main bio displayed on the about page.")
    
    # Social Media Links
    twitter_url = models.URLField(blank=True, null=True)
    facebook_url = models.URLField(blank=True, null=True)
    instagram_url = models.URLField(blank=True, null=True)
    youtube_url = models.URLField(blank=True, null=True)
    tiktok_url = models.URLField(blank=True, null=True)
    
    # Contact Info
    contact_email = models.EmailField(blank=True, null=True)

    class Meta:
        verbose_name = "Site Configuration"
        verbose_name_plural = "Site Configuration"

    def __str__(self):
        return self.website_name


class FAQ(BaseModel):
    """
    Stores individual Question and Answer pairs.
    """
    question = models.CharField(max_length=500)
    answer = models.TextField()
    is_active = models.BooleanField(default=True, help_text="Uncheck this to hide the FAQ without deleting it.")
    order = models.PositiveIntegerField(default=0, help_text="Used to sort the FAQs on the page.")

    class Meta:
        ordering = ['order']
        verbose_name = "FAQ"
        verbose_name_plural = "FAQs"

    def __str__(self):
        return self.question
    


# =====================================================
# Information
# =====================================================
class Information(BaseModel):
    category = models.CharField(max_length=100)
    sub_category = models.CharField(max_length=100, blank=True, null=True)
    categorydesc = models.TextField(blank=True, null=True)
    title = models.CharField(max_length=200)
    desc = models.TextField(blank=True, null=True)
  

    image = models.ImageField(
        upload_to=random_filename,
        blank=True,
        null=True
    )
    class Meta:
        verbose_name = "Information"
        verbose_name_plural = "Information"
        ordering = ["category", "sub_category", "title"]

    def __str__(self):
        return f"{self.category} → {self.sub_category or 'General'}: {self.title}"




class DashboardHero(models.Model):
    """Text content for the dashboard hero. The newest active row is served."""

    title = models.CharField(max_length=120)
    subtitle = models.TextField(blank=True)
    cta_label = models.CharField(max_length=40, blank=True)
    cta_url = models.CharField(max_length=200, blank=True)
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class DashboardImage(models.Model):
    hero = models.ForeignKey(
        DashboardHero, related_name="images", on_delete=models.CASCADE
    )
    image = models.ImageField(upload_to="dashboard/")
    alt = models.CharField(max_length=140, blank=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.hero_id} / {self.order}"


def empty_article_content():
    return {"type": "doc", "content": [{"type": "paragraph"}]}


class Article(BaseModel):
    """Editorial article shown to visitors only after it is published."""

    is_active = models.BooleanField(
        default=False,
        help_text="Publish this article on the public dashboard and article page.",
    )
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    summary = models.CharField(max_length=400)
    content = models.JSONField(default=empty_article_content)
    cover_image = models.ImageField(
        upload_to="articles/",
        blank=True,
        null=True,
    )
    cover_image_alt = models.CharField(max_length=200, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.title)[:200] or "article"
            candidate = base_slug
            suffix = 2
            while type(self).objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                ending = f"-{suffix}"
                candidate = f"{base_slug[:220 - len(ending)]}{ending}"
                suffix += 1
            self.slug = candidate

        if self.is_active and self.published_at is None:
            self.published_at = timezone.now()

        super().save(*args, **kwargs)

    def __str__(self):
        return self.title
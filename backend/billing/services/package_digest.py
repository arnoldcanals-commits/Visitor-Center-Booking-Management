from decimal import Decimal


def _price_summary(base_amount, discount_amount, scope):
    base = Decimal(str(base_amount or 0))
    discount = Decimal(str(discount_amount or 0))
    final = max(base - discount, Decimal("0.00"))

    if final == 0:
        price = f"Free (was ₱{base:,.2f})" if base else "Free"
    elif discount:
        price = f"₱{final:,.2f} (was ₱{base:,.2f}; save ₱{discount:,.2f})"
    else:
        price = f"₱{final:,.2f}"

    return f"{price} · {scope}"


def package_digest(package):
    activities = [
        activity
        for activity in package.activities.all()
        if activity.is_active and not activity.is_archived
    ]
    package_bill_items = list(package.package_bill_items.select_related("fee_type").all())
    sections = []

    if activities:
        lines = [
            f"- {activity.name}: {_price_summary(activity.extra_price, activity.discount_amount, 'per guest')}"
            for activity in activities
        ]
        sections.append("Activities:\n" + "\n".join(lines))

    if package_bill_items:
        lines = [
            f"- {item.fee_type.name}: {_price_summary(item.base_amount, item.discount_amount, 'per guest' if item.billing_scope == 'guest' else 'per booking')}"
            for item in package_bill_items
        ]
        sections.append("Package charges:\n" + "\n".join(lines))

    return "\n".join(sections) if sections else (package.digest or "")

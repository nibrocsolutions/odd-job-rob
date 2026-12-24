import hashlib
import hmac
import os
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")

NOTICES = {
    "saved": "Saved.",
    "unlocked": "Office unlocked on this browser.",
    "needed": "Enter the office password to continue.",
    "bad-password": "That password did not match.",
    "no-password": "The office password is not set yet. Set it on this page.",
    "password-mismatch": "Those two passwords did not match.",
    "password-taken": "An office password is already set. Enter it to unlock.",
    "paid": "Payment recorded.",
    "refunded": "Refund recorded.",
    "deleted": "Deleted.",
    "pay-link": "Pay link is ready to send.",
    "sent": "Pay link emailed.",
    "send-failed": "The email did not send. Use Open in Mail instead.",
    "send-off": "Server email is not connected. Use Open in Mail, which uses the mail app on this phone.",
    "stripe-off": "Card checkout needs a Stripe secret key. Cash, check, and pay links still work.",
    "stripe-error": "Stripe did not start the checkout. Nothing was charged.",
    "card-paid": "Stripe confirmed the card payment.",
    "card-pending": "Stripe has not confirmed that payment yet.",
    "card-cancelled": "The card checkout was closed before payment.",
    "nothing-due": "This job has nothing due.",
    "too-small": "Stripe cannot charge less than $0.50. Record this balance as cash or check.",
    "too-large": "A single card checkout is limited to $100,000. Record the payment in parts.",
    "invalid": "Check the form and try again.",
    "contact-sent": "Message received. Rob will follow up.",
    "too-many": "Too many messages just now. Try again in a little while.",
    "photo-type": "Use a JPEG, PNG, or WebP image.",
    "photo-size": "That image is too large. Keep it under 1.5 MB.",
    "samples": "Sample jobs removed.",
    "origin": "This browser did not share a return address, so checkout did not start.",
}

BAD_NOTICES = {
    "bad-password",
    "invalid",
    "too-many",
    "stripe-error",
    "send-failed",
    "needed",
    "no-password",
    "password-mismatch",
    "password-taken",
    "photo-type",
    "photo-size",
}

CATEGORIES = ("software", "hvac", "fixtures", "wifi", "household", "other")
STATUSES = ("inquiry", "scheduled", "in_progress", "completed", "invoiced", "paid", "cancelled")
PRIORITIES = ("low", "normal", "urgent")
LINE_KINDS = ("labor", "material", "other")
CATEGORY_LABELS = {
    "software": "Software",
    "hvac": "HVAC",
    "fixtures": "Fixtures",
    "wifi": "Wi-Fi",
    "household": "Household",
    "other": "Other",
}
STATUS_LABELS = {
    "inquiry": "Inquiry",
    "scheduled": "Scheduled",
    "in_progress": "In progress",
    "completed": "Completed",
    "invoiced": "Invoiced",
    "paid": "Paid",
    "cancelled": "Cancelled",
}
PRIORITY_LABELS = {"low": "Low", "normal": "Normal", "urgent": "Urgent"}
KIND_LABELS = {"labor": "Time", "material": "Materials", "other": "Other"}
METHOD_LABELS = {"stripe": "Card", "cash": "Cash", "check": "Check", "other": "Other"}

OFFERINGS = [
    {
        "slug": "software",
        "title": "Software",
        "summary": "Websites, web apps, and small software.",
        "detail": "A straightforward business site, a small web app, or a repair on something you already run. The work is scoped before it starts, and it stays small enough for one person to finish.",
        "examples": ["A brochure site", "A small web app for a shop", "A fix on software you already have"],
    },
    {
        "slug": "hvac",
        "title": "Light HVAC",
        "summary": "Limited heating and cooling jobs.",
        "detail": "Checking refrigerant and replacing a capacitor are the kind of calls this covers. A full system install, a change-out, or work that needs a license Rob does not hold is a job he will turn down.",
        "examples": ["Checking refrigerant levels", "Replacing a capacitor"],
    },
    {
        "slug": "fixtures",
        "title": "Light fixtures",
        "summary": "Replacing a fixture that is already there.",
        "detail": "Taking down an existing fixture and putting the replacement up. New circuits and whole-room rewires are outside this.",
        "examples": ["Swap an existing ceiling light", "Replace a fixture you already bought"],
    },
    {
        "slug": "wifi",
        "title": "Home Wi-Fi",
        "summary": "Setup and a health check.",
        "detail": "Getting a home network standing, or finding out why the one you have is unreliable. This is a check and a setup, not a cable run through the walls.",
        "examples": ["New router setup", "A health check when the signal keeps dropping"],
    },
    {
        "slug": "household",
        "title": "Household",
        "summary": "Picture hanging and similar small jobs.",
        "detail": "Frames on the wall, and other household jobs that are limited, clear, and easier with someone careful.",
        "examples": ["Hanging pictures", "A short list of small mounting jobs"],
    },
    {
        "slug": "other",
        "title": "Other odd jobs",
        "summary": "If it is small and clear, ask.",
        "detail": "The shop is named for the work that falls between a specialist and a free afternoon. If the job is bigger than one person, or it needs a trade license, Rob will say so.",
        "examples": ["A defined errand around the house", "A small job that does not fit the list"],
    },
]


def clean_text(value, limit: int) -> str:
    text = "" if value is None else str(value)
    text = re.sub(r"[\u0000-\u0008\u000B\u000C\u000E-\u001F]", "", text).strip()
    return text[:limit]


def safe_email(value: str) -> str:
    text = clean_text(value, 254)
    if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", text):
        return text
    return ""


def notice_text(code: str | None) -> str | None:
    if not code:
        return None
    return NOTICES.get(code)


def now_utc() -> str:
    return datetime.now(tz=NY).astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%d %H:%M:%S")


def parse_stamp(value) -> datetime | None:
    if not value:
        return None
    text = str(value).replace("T", " ").replace("Z", "")
    text = text[:19]
    try:
        parsed = datetime.strptime(text, "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None
    return parsed.replace(tzinfo=ZoneInfo("UTC"))


def format_when(value) -> str:
    parsed = parse_stamp(value)
    if not parsed:
        return "Not scheduled"
    local = parsed.astimezone(NY)
    hour = local.strftime("%I").lstrip("0") or "12"
    return f"{local.strftime('%a, %b')} {local.day}, {hour}:{local.strftime('%M %p')}"


def format_day(value: datetime | None = None) -> str:
    local = (value or datetime.now(tz=NY)).astimezone(NY)
    return f"{local.strftime('%A, %B')} {local.day}"


def zoned_input_to_utc(value: str) -> str | None:
    match = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})", (value or "").strip())
    if not match:
        return None
    year, month, day, hour, minute = (int(part) for part in match.groups())
    if not (1 <= month <= 12 and 1 <= day <= 31 and hour <= 23 and minute <= 59):
        return None
    try:
        local = datetime(year, month, day, hour, minute, tzinfo=NY)
    except ValueError:
        return None
    return local.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%d %H:%M:%S")


def utc_to_input(value) -> str:
    parsed = parse_stamp(value)
    if not parsed:
        return ""
    local = parsed.astimezone(NY)
    return local.strftime("%Y-%m-%dT%H:%M")


def day_bounds() -> tuple[str, str]:
    local = datetime.now(tz=NY)
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)
    utc = ZoneInfo("UTC")
    return (
        start.astimezone(utc).strftime("%Y-%m-%d %H:%M:%S"),
        end.astimezone(utc).strftime("%Y-%m-%d %H:%M:%S"),
    )


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${digest.hex()}"


def password_matches(password: str, stored: str) -> bool:
    parts = stored.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    salt_hex, hash_hex = parts[1], parts[2]
    if not re.fullmatch(r"[0-9a-f]{32}", salt_hex) or not re.fullmatch(r"[0-9a-f]{64}", hash_hex):
        return False
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=16384, r=8, p=1, dklen=32)
    return hmac.compare_digest(digest, bytes.fromhex(hash_hex))


def acceptable_password(password: str) -> bool:
    return 8 <= len(password) <= 200 and not re.search(r"[\u0000-\u001f]", password)


def stripe_mode(key: str) -> str:
    if re.fullmatch(r"(sk|rk)_live_[A-Za-z0-9]{12,}", key or ""):
        return "live"
    if re.fullmatch(r"(sk|rk)_test_[A-Za-z0-9]{12,}", key or ""):
        return "test"
    return "off"


def acceptable_webhook(value: str) -> bool:
    return bool(re.fullmatch(r"whsec_[A-Za-z0-9]{6,}", value or "")) and len(value) <= 200


def acceptable_resend(value: str) -> bool:
    return bool(re.fullmatch(r"re_[A-Za-z0-9_]{5,}", value or "")) and len(value) <= 200


def acceptable_ntfy_topic(value: str) -> bool:
    return bool(re.fullmatch(r"[-_A-Za-z0-9]{1,64}", value or ""))


def secret_tail(value: str) -> str:
    return value[-4:] if len(value) >= 16 else ""


def same_origin(request) -> bool:
    method = request.method.upper()
    if method in {"GET", "HEAD", "OPTIONS"}:
        return True
    site = request.headers.get("sec-fetch-site")
    if site in {"same-origin", "none"}:
        return True
    if site is None:
        origin = request.headers.get("origin")
        return bool(origin and origin != "null")
    return False


def request_origin(request) -> str | None:
    site = request.headers.get("sec-fetch-site")
    if site is not None and site not in {"same-origin", "none"}:
        return None
    origin = request.headers.get("origin")
    if not origin or origin == "null":
        return None
    if not origin.startswith("https://") and not origin.startswith("http://"):
        return None
    return origin.rstrip("/")


def safe_next_path(value: str) -> str | None:
    if re.fullmatch(r"/office/jobs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:/pay)?", value or "", re.I):
        return value
    if re.fullmatch(r"/pay/[0-9a-f]{64}", value or ""):
        return value
    return None


def checkout_url(value: str) -> str | None:
    from urllib.parse import urlparse

    try:
        parsed = urlparse(value)
    except ValueError:
        return None
    if parsed.scheme == "https" and parsed.hostname == "checkout.stripe.com":
        return value
    return None


def image_type(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    return None

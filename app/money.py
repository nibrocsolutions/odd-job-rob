MAX_MONEY_CENTS = 10_000_000_00
MAX_CHECKOUT_CENTS = 10_000_000
MIN_CHECKOUT_CENTS = 50


def line_amount_cents(quantity: str, unit_price_cents: int) -> int:
    if not isinstance(unit_price_cents, int) or unit_price_cents < 0 or unit_price_cents > MAX_MONEY_CENTS:
        raise ValueError("Price is out of range.")
    if not _qty_ok(quantity):
        raise ValueError("Quantity is out of range.")
    whole, _, frac = quantity.partition(".")
    hundredths = int(whole) * 100 + int((frac + "00")[:2])
    cents = (hundredths * unit_price_cents + 50) // 100
    if cents > MAX_MONEY_CENTS:
        raise ValueError("Line total is out of range.")
    return cents


def compute_totals(lines, tax_rate_bps: int, tax_labor: bool, discount_cents: int) -> dict:
    subtotal = 0
    taxable = 0
    rate = max(0, int(tax_rate_bps))
    for line in lines:
        amount = line_amount_cents(str(line["quantity"]), int(line["unit_price_cents"]))
        subtotal += amount
        if not (line["kind"] == "labor" and not tax_labor):
            taxable += amount
    tax = (taxable * rate + 5000) // 10000
    requested = max(0, int(discount_cents))
    discount = min(requested, subtotal + tax)
    return {
        "subtotal_cents": subtotal,
        "taxable_cents": taxable,
        "tax_cents": tax,
        "discount_cents": discount,
        "total_cents": subtotal + tax - discount,
    }


def dollars_to_cents(raw: str):
    cleaned = raw.strip().replace("$", "").replace(",", "").replace(" ", "")
    if not __import__("re").fullmatch(r"\d+(\.\d{1,2})?", cleaned):
        return None
    whole, _, frac = cleaned.partition(".")
    cents = int(whole) * 100 + int((frac + "00")[:2])
    if cents > MAX_MONEY_CENTS:
        return None
    return cents


def parse_quantity(raw: str):
    cleaned = raw.strip()
    if not __import__("re").fullmatch(r"\d+(\.\d{1,2})?", cleaned):
        return None
    value = float(cleaned)
    if not (value > 0) or value > 100_000:
        return None
    return f"{value:.2f}"


def cents_to_input(cents: int) -> str:
    safe = cents if isinstance(cents, int) and cents >= 0 else 0
    return f"{safe / 100:.2f}"


def format_money(cents: int) -> str:
    safe = cents if isinstance(cents, int) else 0
    sign = "-" if safe < 0 else ""
    safe = abs(safe)
    return f"{sign}${safe // 100:,}.{safe % 100:02d}"


def _qty_ok(quantity: str) -> bool:
    return bool(__import__("re").fullmatch(r"\d+(\.\d{1,2})?", quantity))

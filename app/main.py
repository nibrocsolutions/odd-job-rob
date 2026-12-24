from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.db import init
from app import ledger
from app.db import db
from app.money import cents_to_input, dollars_to_cents, format_money, parse_quantity
from app.textutil import (
    BAD_NOTICES,
    CATEGORIES,
    CATEGORY_LABELS,
    KIND_LABELS,
    LINE_KINDS,
    METHOD_LABELS,
    OFFERINGS,
    PRIORITIES,
    PRIORITY_LABELS,
    STATUSES,
    STATUS_LABELS,
    acceptable_password,
    clean_text,
    format_day,
    format_when,
    image_type,
    notice_text,
    request_origin,
    safe_email,
    same_origin,
    stripe_mode,
    safe_next_path,
    utc_to_input,
    zoned_input_to_utc,
)

ROOT = Path(__file__).resolve().parent.parent
templates = Jinja2Templates(directory=str(ROOT / "templates"))
templates.env.globals.update(
    format_money=format_money,
    format_when=format_when,
    format_day=format_day,
    notice_text=notice_text,
    bad_notices=BAD_NOTICES,
    category_labels=CATEGORY_LABELS,
    status_labels=STATUS_LABELS,
    priority_labels=PRIORITY_LABELS,
    kind_labels=KIND_LABELS,
    method_labels=METHOD_LABELS,
    categories=CATEGORIES,
    statuses=STATUSES,
    priorities=PRIORITIES,
    line_kinds=LINE_KINDS,
    cents_to_input=cents_to_input,
    utc_to_input=utc_to_input,
    stripe_mode=stripe_mode,
)

app = FastAPI()
app.mount("/static", StaticFiles(directory=str(ROOT / "static")), name="static")


@app.on_event("startup")
def startup():
    init()


@app.exception_handler(Exception)
async def quiet_error(request: Request, exc: Exception):
    if isinstance(exc, StarletteHTTPException):
        return HTMLResponse(exc.detail if isinstance(exc.detail, str) else "Not found", status_code=exc.status_code)
    return HTMLResponse("Something went wrong.", status_code=500)


def go(path: str, notice: str | None = None) -> RedirectResponse:
    target = path
    if notice:
        target += ("&" if "?" in path else "?") + "notice=" + quote(notice)
    return RedirectResponse(target, status_code=303)


def blocked():
    return Response("Blocked", status_code=403)


def render(request: Request, name: str, status_code: int = 200, **context):
    context["request"] = request
    context["path"] = request.url.path
    context["flash"] = request.query_params.get("notice")
    with db() as conn:
        context.setdefault("shop", ledger.shop(conn))
    return templates.TemplateResponse(request, name, context, status_code=status_code)


def office_or_redirect(request: Request):
    with db() as conn:
        ok = ledger.session_ok(conn, request.cookies.get("ojr_session"))
    if ok:
        return None
    return go("/office/login", "needed")


def cookie_secure(request: Request) -> bool:
    forwarded = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip()
    return forwarded == "https" or request.url.scheme == "https"


def form_dict(form) -> dict:
    return {key: form.get(key) for key in form.keys()}


@app.get("/favicon.ico")
def favicon():
    return FileResponse(ROOT / "static" / "favicon.ico", media_type="image/x-icon")


@app.get("/", response_class=HTMLResponse)
def home(request: Request):
    return render(request, "home.html", offerings=OFFERINGS)


@app.get("/services", response_class=HTMLResponse)
def services(request: Request):
    return render(request, "services.html", offerings=OFFERINGS)


@app.get("/about", response_class=HTMLResponse)
def about(request: Request):
    with db() as conn:
        row = ledger.shop(conn)
    return render(request, "about.html", shop=row)


@app.get("/contact", response_class=HTMLResponse)
def contact(request: Request):
    with db() as conn:
        row = ledger.shop(conn)
    return render(request, "contact.html", shop=row)


@app.post("/contact")
async def contact_post(request: Request):
    if not same_origin(request):
        return blocked()
    form = await request.form()
    if str(form.get("company_website") or "").strip():
        return go("/contact", "contact-sent")
    with db() as conn:
        if ledger.recent_inquiries(conn) >= 8:
            return go("/contact", "too-many")
        name = clean_text(form.get("name"), 120)
        phone = clean_text(form.get("phone"), 40)
        email = safe_email(str(form.get("email") or ""))
        category = str(form.get("category") or "")
        message = clean_text(form.get("message"), 2000)
        address = clean_text(form.get("address"), 300)
        if not name or not message or category not in CATEGORIES or (not phone and not email):
            return go("/contact", "invalid")
        customer_id = ledger.create_customer(conn, name, phone, email, address)
        if not customer_id:
            return go("/contact", "invalid")
        job_id = ledger.create_job(conn, customer_id, message[:140], category, message, address, "inquiry", "normal", None, "", "contact")
        if not job_id:
            return go("/contact", "invalid")
        row = conn.execute("select number from jobs where id = ?", (job_id,)).fetchone()
        number = row["number"] if row else ""
    with db() as conn:
        ledger.notify_request(conn, name, phone, email, category, message, address, number)
    return go("/contact", "contact-sent")


@app.get("/portrait")
def portrait():
    with db() as conn:
        row = ledger.shop(conn)
        if row["photo"]:
            return Response(row["photo"], media_type=row["photo_type"] or "image/jpeg", headers={"Cache-Control": "public, max-age=3600"})
    return FileResponse(ROOT / "static" / "rob.jpg", media_type="image/jpeg", headers={"Cache-Control": "public, max-age=3600"})


@app.get("/office/login", response_class=HTMLResponse)
def login_page(request: Request):
    with db() as conn:
        if ledger.session_ok(conn, request.cookies.get("ojr_session")):
            return go("/office")
        configured = ledger.password_configured(conn)
    return render(request, "login.html", configured=configured)


@app.post("/office/login")
async def login_post(request: Request):
    if not same_origin(request):
        return blocked()
    form = await request.form()
    password = str(form.get("password") or "")
    if len(password) > 200:
        return go("/office/login", "bad-password")
    with db() as conn:
        matched = ledger.check_password(conn, password)
        if matched == "unset":
            return go("/office/login", "no-password")
        if matched != "ok":
            return go("/office/login", "bad-password")
        token = ledger.start_session(conn)
    response = go("/office", "unlocked")
    response.set_cookie("ojr_session", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 30, path="/", secure=cookie_secure(request))
    return response


@app.post("/office/setup")
async def setup_post(request: Request):
    if not same_origin(request):
        return blocked()
    with db() as conn:
        if ledger.password_configured(conn):
            return go("/office/login", "password-taken")
    form = await request.form()
    password = str(form.get("password") or "").strip()
    confirm = str(form.get("confirm") or "").strip()
    if password != confirm:
        return go("/office/login", "password-mismatch")
    if not acceptable_password(password):
        return go("/office/login", "invalid")
    with db() as conn:
        claimed = ledger.claim_password(conn, password)
        if claimed == "limited":
            return go("/office/login", "too-many")
        if claimed != "ok":
            return go("/office/login", "password-taken")
        token = ledger.start_session(conn)
    response = go("/office/admin", "unlocked")
    response.set_cookie("ojr_session", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 30, path="/", secure=cookie_secure(request))
    return response


@app.post("/office/logout")
async def logout(request: Request):
    if not same_origin(request):
        return blocked()
    with db() as conn:
        ledger.end_session(conn, request.cookies.get("ojr_session"))
    response = go("/office/login")
    response.delete_cookie("ojr_session", path="/")
    return response


@app.get("/office", response_class=HTMLResponse)
def today(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        scheduled, due, open_jobs = ledger.today_board(conn)
        mode = stripe_mode(ledger.secret_value(conn, "STRIPE_SECRET_KEY"))
    return render(request, "today.html", scheduled=scheduled, due=due, open_jobs=open_jobs, stripe_mode=mode)


@app.get("/office/jobs", response_class=HTMLResponse)
def jobs_page(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    category = request.query_params.get("category") or ""
    status = request.query_params.get("status") or ""
    query = request.query_params.get("q") or ""
    with db() as conn:
        jobs = ledger.list_jobs(conn, category, status, query)
    return render(request, "jobs.html", jobs=jobs, category=category, status=status, query=query)


@app.get("/office/jobs/new", response_class=HTMLResponse)
def new_job(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        customers = ledger.list_customers(conn)
    return render(request, "job_new.html", customers=customers, selected=request.query_params.get("customer") or "")


@app.post("/office/jobs")
async def jobs_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    with db() as conn:
        customer_id = str(form.get("customer_id") or "")
        if not customer_id:
            customer_id = ledger.create_customer(conn, form.get("customer_name"), form.get("phone"), form.get("email")) or ""
        if not customer_id:
            return go("/office/jobs/new", "invalid")
        scheduled = zoned_input_to_utc(str(form.get("scheduled_start") or "")) if form.get("scheduled_start") else None
        if form.get("scheduled_start") and not scheduled:
            return go("/office/jobs/new", "invalid")
        job_id = ledger.create_job(
            conn,
            customer_id,
            form.get("title"),
            str(form.get("category") or ""),
            form.get("description"),
            form.get("service_address"),
            str(form.get("status") or "inquiry"),
            str(form.get("priority") or "normal"),
            scheduled,
            form.get("customer_note"),
            "office",
        )
    if not job_id:
        return go("/office/jobs/new", "invalid")
    return go(f"/office/jobs/{job_id}", "saved")


@app.get("/office/jobs/{job_id}", response_class=HTMLResponse)
def job_page(request: Request, job_id: str):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        found = ledger.get_job(conn, job_id)
    if not found:
        return render(request, "not_found.html", 404)
    job, lines, notes, events, payments = found
    return render(request, "job.html", job=job, lines=lines, notes=notes, events=events, payments=payments)


@app.get("/office/jobs/{job_id}/pay", response_class=HTMLResponse)
def pay_page(request: Request, job_id: str):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        found = ledger.get_job(conn, job_id)
        if not found:
            return render(request, "not_found.html", 404)
        job, lines, notes, events, payments = found
        link = ledger.current_pay_link(conn, job_id)
        mode = stripe_mode(ledger.secret_value(conn, "STRIPE_SECRET_KEY"))
        email_ready = ledger.mail_ready(conn)
    return render(request, "pay_office.html", job=job, link=link, stripe_mode=mode, email_ready=email_ready)


@app.post("/office/jobs/{job_id}")
async def job_post(request: Request, job_id: str):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    intent = str(form.get("intent") or "")
    back = f"/office/jobs/{job_id}"
    pay = f"{back}/pay"
    with db() as conn:
        if intent == "add-line":
            quantity = parse_quantity(str(form.get("quantity") or ""))
            price = dollars_to_cents(str(form.get("unit_price") or ""))
            ok = bool(quantity and price is not None and ledger.add_line(conn, job_id, str(form.get("kind") or ""), form.get("description"), quantity, price))
            return go(back, "saved" if ok else "invalid")
        if intent == "delete-line":
            ok = ledger.delete_line(conn, job_id, str(form.get("line_id") or ""))
            return go(back, "saved" if ok else "invalid")
        if intent == "note":
            ok = ledger.add_note(conn, job_id, form.get("body"))
            return go(back, "saved" if ok else "invalid")
        if intent == "details":
            scheduled = zoned_input_to_utc(str(form.get("scheduled_start") or "")) if form.get("scheduled_start") else None
            if form.get("scheduled_start") and not scheduled:
                return go(back, "invalid")
            ok = ledger.update_job(conn, job_id, {
                "title": form.get("title"),
                "category": form.get("category"),
                "description": form.get("description"),
                "service_address": form.get("service_address"),
                "priority": form.get("priority"),
                "scheduled": scheduled,
                "customer_note": form.get("customer_note"),
                "discount": form.get("discount"),
                "tax_percent": form.get("tax_percent"),
                "tax_labor": form.get("tax_labor") == "on" or form.get("tax_labor") == "yes",
            })
            return go(back, "saved" if ok else "invalid")
        if intent == "status":
            ok = ledger.set_status(conn, job_id, str(form.get("status") or ""))
            return go(back, "saved" if ok else "invalid")
        if intent == "delete":
            if form.get("confirm") != "yes" or not ledger.delete_job(conn, job_id):
                return go(back, "invalid")
            return go("/office/jobs", "deleted")
        if intent == "manual-payment":
            amount = dollars_to_cents(str(form.get("amount") or ""))
            ok = amount is not None and ledger.record_payment(conn, job_id, amount, str(form.get("method") or ""), form.get("note"))
            return go(pay, "paid" if ok else "invalid")
        if intent == "refund":
            result = ledger.refund_payment(conn, job_id, str(form.get("payment_id") or ""))
            if result == "stripe":
                return go(back, "stripe-error")
            return go(back, "refunded" if result == "ok" else "invalid")
        if intent == "pay-link":
            token = ledger.ensure_pay_link(conn, job_id)
            return go(pay, "pay-link" if token else "invalid")
        if intent == "email":
            email = safe_email(str(form.get("email") or ""))
            origin = request_origin(request)
            if not email or not origin:
                return go(pay, "invalid")
            if not ledger.mail_ready(conn):
                return go(pay, "send-off")
            found = ledger.get_job(conn, job_id)
            if not found:
                return go(pay, "invalid")
            job = found[0]
            due = max(0, int(job["total_cents"]) - int(job["paid_cents"]))
            if due <= 0:
                return go(pay, "nothing-due")
            token = ledger.ensure_pay_link(conn, job_id)
            if not token:
                return go(pay, "invalid")
            sent = ledger.send_email(conn, email, f"Payment for {job['number']}", f"You can pay {format_money(due)} for {job['number']} {job['title']} here:\n\n{origin}/pay/{token}\n\nOdd Job Rob\nhttps://nibrocsolutions.com\n")
            return go(pay, "sent" if sent else "send-failed")
    return go(back, "invalid")


@app.post("/office/jobs/{job_id}/checkout")
async def job_checkout(request: Request, job_id: str):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    origin = request_origin(request)
    pay = f"/office/jobs/{job_id}/pay"
    if not origin:
        return go(pay, "origin")
    with db() as conn:
        result = ledger.start_checkout(conn, job_id, origin, pay)
    if "error" in result:
        return go(pay, result["error"])
    return RedirectResponse(result["url"], status_code=303)


@app.get("/office/customers", response_class=HTMLResponse)
def customers_page(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    query = request.query_params.get("q") or ""
    with db() as conn:
        customers = ledger.list_customers(conn, query)
    return render(request, "customers.html", customers=customers, query=query)


@app.get("/office/customers/new", response_class=HTMLResponse)
def customer_new(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    return render(request, "customer_new.html")


@app.post("/office/customers")
async def customers_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    with db() as conn:
        customer_id = ledger.create_customer(conn, form.get("name"), form.get("phone"), form.get("email"), form.get("address_line"), form.get("notes"))
    if not customer_id:
        return go("/office/customers/new", "invalid")
    return go(f"/office/customers/{customer_id}", "saved")


@app.get("/office/customers/{customer_id}", response_class=HTMLResponse)
def customer_page(request: Request, customer_id: str):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        customer = ledger.get_customer(conn, customer_id)
        jobs = ledger.jobs_for_customer(conn, customer_id) if customer else []
    if not customer:
        return render(request, "not_found.html", 404)
    return render(request, "customer.html", customer=customer, jobs=jobs)


@app.post("/office/customers/{customer_id}")
async def customer_post(request: Request, customer_id: str):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    intent = str(form.get("intent") or "")
    with db() as conn:
        if intent == "delete":
            if form.get("confirm") != "yes" or not ledger.delete_customer(conn, customer_id):
                return go(f"/office/customers/{customer_id}", "invalid")
            return go("/office/customers", "deleted")
        ok = ledger.save_customer(conn, customer_id, form_dict(form))
    return go(f"/office/customers/{customer_id}", "saved" if ok else "invalid")


@app.get("/office/payments", response_class=HTMLResponse)
def payments_page(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        payments = ledger.recent_payments(conn)
    return render(request, "payments.html", payments=payments)


@app.get("/office/profile", response_class=HTMLResponse)
def profile_page(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        row = ledger.shop(conn)
        mode = stripe_mode(ledger.secret_value(conn, "STRIPE_SECRET_KEY"))
        email_ready = ledger.mail_ready(conn)
    return render(request, "profile.html", shop=row, stripe_mode=mode, email_ready=email_ready)


@app.post("/office/profile")
async def profile_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    fields = form_dict(form)
    fields["tax_labor"] = form.get("tax_labor") in {"on", "yes"}
    with db() as conn:
        ok = ledger.save_profile(conn, fields)
    return go("/office/profile", "saved" if ok else "invalid")


@app.post("/office/profile/photo")
async def photo_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    if str(form.get("intent") or "") == "clear":
        with db() as conn:
            ledger.clear_photo(conn)
        return go("/office/profile", "saved")
    photo = form.get("photo")
    if photo is None or not hasattr(photo, "read"):
        return go("/office/profile", "photo-type")
    data = await photo.read()
    if len(data) > 1_500_000:
        return go("/office/profile", "photo-size")
    mime = image_type(data)
    if not mime:
        return go("/office/profile", "photo-type")
    with db() as conn:
        ledger.save_photo(conn, data, mime)
    return go("/office/profile", "saved")


@app.get("/office/admin", response_class=HTMLResponse)
def admin_page(request: Request):
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        status = ledger.connection_status(conn)
    return render(request, "admin.html", status=status)


@app.post("/office/admin")
async def admin_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    form = await request.form()
    fields = {
        "password": form.get("password"),
        "confirm": form.get("confirm"),
        "clear_password": form.get("clear_password") == "yes",
        "stripe_secret_key": form.get("stripe_secret_key"),
        "clear_stripe": form.get("clear_stripe") == "yes",
        "stripe_webhook_secret": form.get("stripe_webhook_secret"),
        "clear_webhook": form.get("clear_webhook") == "yes",
        "resend_api_key": form.get("resend_api_key"),
        "clear_resend": form.get("clear_resend") == "yes",
        "resend_from": form.get("resend_from"),
        "ntfy_topic": form.get("ntfy_topic"),
        "clear_ntfy": form.get("clear_ntfy") == "yes",
    }
    with db() as conn:
        result = ledger.save_connections(conn, fields)
    if result == "mismatch":
        return go("/office/admin", "password-mismatch")
    return go("/office/admin", "saved" if result == "ok" else "invalid")


@app.post("/office/sample")
async def sample_post(request: Request):
    if not same_origin(request):
        return blocked()
    denied = office_or_redirect(request)
    if denied:
        return denied
    with db() as conn:
        ledger.delete_samples(conn)
    return go("/office", "samples")


@app.get("/pay/{token}", response_class=HTMLResponse)
def bill_page(request: Request, token: str):
    with db() as conn:
        bill = ledger.public_bill(conn, token)
        mode = stripe_mode(ledger.secret_value(conn, "STRIPE_SECRET_KEY"))
    if not bill:
        return render(request, "not_found.html", 404)
    return render(request, "bill.html", bill=bill, token=token, stripe_mode=mode)


@app.post("/pay/{token}/checkout")
async def bill_checkout(request: Request, token: str):
    if not same_origin(request):
        return blocked()
    origin = request_origin(request)
    if not origin:
        return go(f"/pay/{token}", "origin")
    with db() as conn:
        bill = ledger.public_bill(conn, token)
        if not bill or bill["expired"]:
            return go(f"/pay/{token}", "invalid")
        result = ledger.start_checkout(conn, bill["job_id"], origin, f"/pay/{token}")
    if "error" in result:
        return go(f"/pay/{token}", result["error"])
    return RedirectResponse(result["url"], status_code=303)


@app.post("/stripe/webhook")
async def webhook(request: Request):
    payload = await request.body()
    if len(payload) > 1_000_000:
        return Response("Too large", status_code=413)
    signature = request.headers.get("stripe-signature") or ""
    with db() as conn:
        secret = ledger.secret_value(conn, "STRIPE_WEBHOOK_SECRET")
        client = ledger.stripe_client(conn)
        if client is None or not secret.startswith("whsec_"):
            return Response("Not accepted", status_code=503)
        try:
            event = client.Webhook.construct_event(payload, signature, secret)
        except Exception:
            return Response("Not accepted", status_code=400)
        data = event["data"]["object"]
        kind = event["type"]
        if kind in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
            ledger.apply_checkout(conn, data)
        elif kind in {"checkout.session.expired", "checkout.session.async_payment_failed"}:
            ledger.close_checkout(conn, str(data.get("id") or ""))
    return Response("ok")


@app.get("/stripe/return")
def stripe_return(request: Request, session_id: str = "", next: str = ""):
    dest = safe_next_path(next) or "/"
    with db() as conn:
        result = ledger.confirm_checkout(conn, session_id)
    notice = {"paid": "card-paid", "off": "stripe-off"}.get(result, "card-pending")
    return go(dest, notice)

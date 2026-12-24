# Odd Job Rob

Odd Job Rob is the public site and job book for Rob Corbin’s one-person shop, a [nibrocsolutions](https://nibrocsolutions.com) company. The site explains the work: software, light HVAC, fixtures, home Wi-Fi, and small household jobs. The office keeps customers, jobs, time and materials, and payments.

The pages are the same HTML and CSS as before. The app itself is Python. Card numbers go to Stripe Checkout. Apple Pay and Google Pay show on Stripe’s page when that account has them turned on. From the field, open a job, choose **Take payment**, and hand the phone over, or send a pay link with the Mail app. Cash and check are recorded on the job without Stripe.

## On the Raspberry Pi

The Pi does not need Python or Node installed. Docker builds the site and serves it on port 8070. From the project folder, these are the three steps:

```bash
git pull
cd odd-job-rob
docker compose up -d --build
```

`docker compose up -d --build` builds the image and starts the site. The site is at http://<the-pi>:8070.

After a change is on the Pi’s copy of the project, change into the folder first, then pull, then rebuild:

```bash
cd odd-job-rob
git pull
docker compose up -d --build
```

The first time, clone the repository, then use the last two commands:

```bash
git clone https://github.com/nibrocsolutions/odd-job-rob.git
cd odd-job-rob
docker compose up -d --build
```

Jobs, customers, and the values saved on Admin stay in the `shop-data` volume. Open `/office` once to set the password, then add Stripe on Admin. Put HTTPS in front of port 8070, with Caddy or nginx, so a phone in the field and Stripe can reach it.

## Office

The first visit to the office sign-in page sets the password. After that, the office asks for it, including from a phone.

The password is stored as a hash, so the site cannot show the old password. If you can still open the office, set a new password on Admin. If you are locked out, remove the saved hash and then open `/office/login` to set a new one:

```bash
cd odd-job-rob
docker compose exec web python -c 'import sqlite3; c=sqlite3.connect("/data/shop.sqlite"); c.execute("delete from app_secrets where name=?", ("ADMIN_PASSWORD",)); c.commit()'
```

If `ADMIN_PASSWORD` is set in the server environment, that value is still the password until you change or remove it there.

Sample customers and jobs are marked Sample and can be removed from Today.

## Connections

Admin, in the office, stores the office password, Stripe keys, optional Resend email, and the ntfy topic. A saved value is used on the next request, so the app does not need a restart. The page shows that a value is saved, not the value itself. The password is stored as a hash.

The same names can still be set in the server environment. A value saved on Admin replaces the environment value until it is removed.

| Name | Use |
| --- | --- |
| `ADMIN_PASSWORD` | Password Rob uses to open the office. |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_` or `rk_`, test or live). |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for `/stripe/webhook`. |
| `RESEND_API_KEY` | Optional. Sends a pay link from the server. |
| `RESEND_FROM` | Optional. A sender address Resend has verified. |
| `NTFY_TOPIC` | Optional. ntfy.sh topic that gets a note when someone sends the contact form. |

Webhook events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `checkout.session.async_payment_failed`.

Until Stripe is saved, the office still records cash and check, and pay links explain that card checkout is off. Open in Mail works without Resend.

## Local

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m unittest discover -s tests
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8070
```

Open http://127.0.0.1:8070. The office is at http://127.0.0.1:8070/office.

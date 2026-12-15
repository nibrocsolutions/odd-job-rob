# Odd Job Rob

Odd Job Rob is the public site and job book for Rob Corbin’s one-person shop, a [nibrocsolutions](https://nibrocsolutions.com) company. The site explains the work: software, light HVAC, fixtures, home Wi-Fi, and small household jobs. The office, built on the same idea as [Daybook](https://github.com/nibrocsolutions/daybook), keeps customers, jobs, time and materials, and payments.

Card numbers go to Stripe Checkout. Apple Pay and Google Pay show on Stripe’s page when that account has them turned on. From the field, open a job, choose **Take payment**, and hand the phone over, or send a pay link with the Mail app. Cash and check are recorded on the job without Stripe.

## Office

`npm run dev` opens the office as a simulated viewer so the screens can be used without a password. That is only for development. `npm start` asks for the office password.

The first visit to the office sign-in page sets that password. After that, the office asks for it, including from a phone.

Sample customers and jobs are marked Sample and can be removed from Today.

## Connections

Admin, in the office, stores the office password, Stripe keys, and optional Resend email. A saved value is used on the next request, so the app does not need a restart. The page shows that a value is saved, not the value itself. The password is stored as a hash.

The same names can still be set in the server environment. A value saved on Admin replaces the environment value until it is removed.

| Name | Use |
| --- | --- |
| `ADMIN_PASSWORD` | Password Rob uses to open the office on a public site. |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_` or `rk_`, test or live). |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for `/api/stripe/webhook`. |
| `RESEND_API_KEY` | Optional. Sends a pay link from the server. |
| `RESEND_FROM` | Optional. A sender address Resend has verified. |

Webhook events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `checkout.session.async_payment_failed`.

Until Stripe is saved, the office still records cash and check, and pay links explain that card checkout is off. Open in Mail works without Resend.

## Raspberry Pi

This app is a normal Next.js site. The publish button in the chat is Grok Build hosting, a different machine from a Raspberry Pi. Skip that dialog when the Pi is the server.

On the Pi, with Node 20 or newer:

```bash
npm install
npm run build
npm start
```

The site listens on port 3000. Put HTTPS in front of it, with Caddy or nginx, so a phone in the field and Stripe can reach it. Jobs, customers, and the values saved on Admin are stored in a `.pglite` folder next to the app and stay there across restarts. Open `/office` once to set the password, then add Stripe on Admin.

Use `npm run dev` only while changing the site. That mode does not lock the office.

## Local

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:3000. The office is at http://127.0.0.1:3000/office.

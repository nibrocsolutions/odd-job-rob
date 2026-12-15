# Odd Job Rob

Odd Job Rob is the public site and job book for Rob Corbin’s one-person shop, a [nibrocsolutions](https://nibrocsolutions.com) company. The site explains the work: software, light HVAC, fixtures, home Wi-Fi, and small household jobs. The office, built on the same idea as [Daybook](https://github.com/nibrocsolutions/daybook), keeps customers, jobs, time and materials, and payments.

Card numbers go to Stripe Checkout. Apple Pay and Google Pay show on Stripe’s page when that account has them turned on. From the field, open a job, choose **Take payment**, and hand the phone over, or send a pay link with the Mail app. Cash and check are recorded on the job without Stripe.

## Office

On this machine the office opens as a simulated viewer so the screens can be used without a password. The published site should be public, so customers can read the pages and open pay links. The first visit to the office sign-in page sets the password. After that, the office asks for it, including from a phone. A private publish hides the whole site behind Grok Build sign-in, which customers cannot pass.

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

## Local

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:3000. The office is at http://127.0.0.1:3000/office.

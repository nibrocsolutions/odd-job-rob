import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptableOfficePassword,
  hashOfficePassword,
  officePasswordMatches,
} from "../src/lib/password.ts";
import {
  acceptableFromAddress,
  acceptableResendKey,
  acceptableWebhookSecret,
  stripeKeyMode,
} from "../src/lib/secrets.ts";

test("stripe keys are test, live, or unusable", () => {
  assert.equal(stripeKeyMode("sk_test_1234567890abcdef"), "test");
  assert.equal(stripeKeyMode("rk_live_1234567890abcdef"), "live");
  assert.equal(stripeKeyMode("pk_test_1234567890abcdef"), "off");
  assert.equal(stripeKeyMode("sk_test_short"), "off");
  assert.equal(stripeKeyMode("sk_test_1234567890abcdef extra"), "off");
});

test("webhook, resend, and from address have a fixed shape", () => {
  assert.equal(acceptableWebhookSecret("whsec_1234567890"), true);
  assert.equal(acceptableWebhookSecret("whsec_"), false);
  assert.equal(acceptableResendKey("re_123456"), true);
  assert.equal(acceptableResendKey("re_"), false);
  assert.equal(acceptableFromAddress("jobs@example.com"), true);
  assert.equal(acceptableFromAddress("not an email"), false);
});

test("office password is stored as a hash", () => {
  assert.equal(acceptableOfficePassword("short"), false);
  assert.equal(acceptableOfficePassword("long-enough"), true);
  const stored = hashOfficePassword("long-enough");
  assert.equal(stored.includes("long-enough"), false);
  assert.equal(officePasswordMatches("long-enough", stored), true);
  assert.equal(officePasswordMatches("long-enough-no", stored), false);
  assert.equal(officePasswordMatches("long-enough", "scrypt$00$11"), false);
});

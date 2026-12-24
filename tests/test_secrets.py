import unittest

from app.textutil import (
    acceptable_ntfy_topic,
    acceptable_password,
    acceptable_resend,
    acceptable_webhook,
    hash_password,
    password_matches,
    safe_email,
    stripe_mode,
)


class SecretTests(unittest.TestCase):
    def test_stripe_keys_are_test_live_or_unusable(self):
        self.assertEqual(stripe_mode("sk_test_1234567890abcdef"), "test")
        self.assertEqual(stripe_mode("rk_live_1234567890abcdef"), "live")
        self.assertEqual(stripe_mode("pk_test_1234567890abcdef"), "off")
        self.assertEqual(stripe_mode("sk_test_short"), "off")
        self.assertEqual(stripe_mode("sk_test_1234567890abcdef extra"), "off")

    def test_webhook_resend_and_from_address_have_a_fixed_shape(self):
        self.assertTrue(acceptable_webhook("whsec_1234567890"))
        self.assertFalse(acceptable_webhook("whsec_"))
        self.assertTrue(acceptable_resend("re_123456"))
        self.assertFalse(acceptable_resend("re_"))
        self.assertEqual(safe_email("jobs@example.com"), "jobs@example.com")
        self.assertEqual(safe_email("not an email"), "")
        self.assertTrue(acceptable_ntfy_topic("odd-job-rob_alerts"))
        self.assertFalse(acceptable_ntfy_topic("bad topic"))
        self.assertFalse(acceptable_ntfy_topic("https://ntfy.sh/topic"))
        self.assertFalse(acceptable_ntfy_topic(""))

    def test_office_password_is_stored_as_a_hash(self):
        self.assertFalse(acceptable_password("short"))
        self.assertTrue(acceptable_password("long-enough"))
        stored = hash_password("long-enough")
        self.assertNotIn("long-enough", stored)
        self.assertTrue(password_matches("long-enough", stored))
        self.assertFalse(password_matches("long-enough-no", stored))
        self.assertFalse(password_matches("long-enough", "scrypt$00$11"))


if __name__ == "__main__":
    unittest.main()

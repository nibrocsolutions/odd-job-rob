import os
import tempfile
import unittest
from unittest.mock import patch

os.environ.setdefault("OJR_DATA", tempfile.mkdtemp(prefix="ojr-ntfy-"))

from app.db import db, init
from app import ledger


class NtfyTests(unittest.TestCase):
    def setUp(self):
        init()

    def test_request_note_posts_to_the_saved_topic(self):
        with db() as conn:
            ledger.put_secret(conn, "NTFY_TOPIC", "odd-job-rob-test")

        class Response:
            status = 200

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        with patch("urllib.request.urlopen", return_value=Response()) as posted:
            with db() as conn:
                sent = ledger.notify_request(
                    conn,
                    "Ada",
                    "555-0102",
                    "ada@example.com",
                    "wifi",
                    "The signal drops.",
                    "12 Oak Street",
                    "OJR-1004",
                )
        self.assertTrue(sent)
        request = posted.call_args.args[0]
        self.assertEqual(request.full_url, "https://ntfy.sh/odd-job-rob-test")
        body = request.data.decode()
        self.assertIn("Ada", body)
        self.assertIn("The signal drops.", body)
        self.assertIn("OJR-1004", body)

    def test_a_bad_topic_does_not_post(self):
        with db() as conn:
            ledger.put_secret(conn, "NTFY_TOPIC", "bad topic")
        with patch("urllib.request.urlopen") as posted:
            with db() as conn:
                sent = ledger.notify_request(conn, "Ada", "", "ada@example.com", "wifi", "Hello", "", "OJR-1004")
        self.assertFalse(sent)
        posted.assert_not_called()


if __name__ == "__main__":
    unittest.main()

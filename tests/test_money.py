import unittest

from app.money import compute_totals, dollars_to_cents, line_amount_cents, parse_quantity
from app.textutil import zoned_input_to_utc


class MoneyTests(unittest.TestCase):
    def test_line_totals_round_half_up(self):
        self.assertEqual(line_amount_cents("1.50", 1000), 1500)
        self.assertEqual(line_amount_cents("1", 8500), 8500)
        self.assertEqual(line_amount_cents("0.01", 50), 1)

    def test_time_can_be_left_untaxed(self):
        totals = compute_totals(
            [
                {"kind": "labor", "quantity": "1", "unit_price_cents": 10000},
                {"kind": "material", "quantity": "1", "unit_price_cents": 2000},
            ],
            1000,
            False,
            0,
        )
        self.assertEqual(totals["subtotal_cents"], 12000)
        self.assertEqual(totals["taxable_cents"], 2000)
        self.assertEqual(totals["tax_cents"], 200)
        self.assertEqual(totals["total_cents"], 12200)

    def test_discount_cannot_exceed_the_bill(self):
        totals = compute_totals([{"kind": "other", "quantity": "2", "unit_price_cents": 500}], 0, True, 5000)
        self.assertEqual(totals["total_cents"], 0)
        self.assertEqual(totals["discount_cents"], 1000)

    def test_dollars_and_quantities_stay_in_range(self):
        self.assertEqual(dollars_to_cents("$1,250.50"), 125050)
        self.assertIsNone(dollars_to_cents("-1"))
        self.assertEqual(parse_quantity("1.5"), "1.50")
        self.assertIsNone(parse_quantity("0"))

    def test_afternoon_in_new_york_is_stored_as_utc(self):
        self.assertEqual(zoned_input_to_utc("2026-01-15T14:00"), "2026-01-15 19:00:00")


if __name__ == "__main__":
    unittest.main()

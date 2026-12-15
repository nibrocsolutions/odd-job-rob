import assert from "node:assert/strict";
import test from "node:test";
import { zonedInputToDate } from "../src/lib/format.ts";
import { computeTotals, dollarsToCents, lineAmountCents, parseQuantity } from "../src/lib/money.ts";
import { passwordsMatch } from "../src/lib/password.ts";

test("line totals round half up", () => {
  assert.equal(lineAmountCents("1.50", 1000), 1500);
  assert.equal(lineAmountCents("1", 8500), 8500);
  assert.equal(lineAmountCents("0.01", 50), 1);
});

test("time can be left untaxed", () => {
  const totals = computeTotals(
    [
      { kind: "labor", quantity: "1", unitPriceCents: 10000 },
      { kind: "material", quantity: "1", unitPriceCents: 2000 },
    ],
    1000,
    false,
    0,
  );
  assert.equal(totals.subtotalCents, 12000);
  assert.equal(totals.taxableCents, 2000);
  assert.equal(totals.taxCents, 200);
  assert.equal(totals.totalCents, 12200);
});

test("discount cannot exceed the bill", () => {
  const totals = computeTotals([{ kind: "other", quantity: "2", unitPriceCents: 500 }], 0, true, 5000);
  assert.equal(totals.totalCents, 0);
  assert.equal(totals.discountCents, 1000);
});

test("dollars and quantities stay in range", () => {
  assert.equal(dollarsToCents("$1,250.50"), 125050);
  assert.equal(dollarsToCents("-1"), null);
  assert.equal(parseQuantity("1.5"), "1.50");
  assert.equal(parseQuantity("0"), null);
});

test("afternoon in New York is stored as UTC", () => {
  const date = zonedInputToDate("2026-01-15T14:00", "America/New_York");
  assert.ok(date);
  assert.equal(date?.toISOString(), "2026-01-15T19:00:00.000Z");
});

test("password check does not treat a different password as a match", () => {
  assert.equal(passwordsMatch("correct horse", "correct horse"), true);
  assert.equal(passwordsMatch("correct horse", "wrong"), false);
  assert.equal(passwordsMatch("", "secret"), false);
});

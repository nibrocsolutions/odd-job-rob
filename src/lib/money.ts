export const MAX_MONEY_CENTS = 10_000_000_00;
export const MAX_CHECKOUT_CENTS = 10_000_000;
export const MIN_CHECKOUT_CENTS = 50;

export type LineInput = {
  kind: string;
  quantity: string;
  unitPriceCents: number;
};

export type Totals = {
  subtotalCents: number;
  taxableCents: number;
  taxCents: number;
  discountCents: number;
  totalCents: number;
};

export function lineAmountCents(quantity: string, unitPriceCents: number): number {
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0 || unitPriceCents > MAX_MONEY_CENTS) {
    throw new Error("Price is out of range.");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(quantity)) {
    throw new Error("Quantity is out of range.");
  }
  const [whole, frac = ""] = quantity.split(".");
  const hundredths = BigInt(whole) * 100n + BigInt((frac + "00").slice(0, 2));
  const cents = (hundredths * BigInt(unitPriceCents) + 50n) / 100n;
  if (cents > BigInt(MAX_MONEY_CENTS)) {
    throw new Error("Line total is out of range.");
  }
  return Number(cents);
}

export function computeTotals(
  lines: LineInput[],
  taxRateBps: number,
  taxLabor: boolean,
  discountCents: number,
): Totals {
  let subtotal = 0;
  let taxable = 0;
  const rate = Math.max(0, Math.trunc(taxRateBps));
  for (const line of lines) {
    const amount = lineAmountCents(line.quantity, line.unitPriceCents);
    subtotal += amount;
    if (!(line.kind === "labor" && !taxLabor)) taxable += amount;
  }
  const tax = Number((BigInt(taxable) * BigInt(rate) + 5000n) / 10000n);
  const requested = Math.max(0, Math.trunc(discountCents));
  const discount = Math.min(requested, subtotal + tax);
  return {
    subtotalCents: subtotal,
    taxableCents: taxable,
    taxCents: tax,
    discountCents: discount,
    totalCents: subtotal + tax - discount,
  };
}

export function dollarsToCents(input: string): number | null {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > MAX_MONEY_CENTS) return null;
  return cents;
}

export function parseQuantity(input: string): string | null {
  const cleaned = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!(value > 0) || value > 100_000) return null;
  return value.toFixed(2);
}

export function centsToInput(cents: number): string {
  const safe = Number.isInteger(cents) && cents >= 0 ? cents : 0;
  return (safe / 100).toFixed(2);
}

export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export function taxBps(raw: string): number | null {
  const cleaned = raw.trim();
  if (cleaned === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const bps = Math.round(Number(cleaned) * 100);
  if (!Number.isInteger(bps) || bps < 0 || bps > 2000) return null;
  return bps;
}

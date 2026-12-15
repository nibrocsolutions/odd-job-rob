import { sql } from "./db";
import { asBool, asIso, cleanText } from "./format";

export type Shop = {
  businessName: string;
  phone: string;
  email: string;
  address: string;
  serviceArea: string;
  timezone: string;
  taxRateBps: number;
  taxLabor: boolean;
  updatedAt: string;
};

const DEFAULT_SHOP: Shop = {
  businessName: "Odd Job Rob",
  phone: "",
  email: "",
  address: "",
  serviceArea: "",
  timezone: "America/New_York",
  taxRateBps: 0,
  taxLabor: true,
  updatedAt: "",
};

type ShopRow = {
  business_name: string;
  phone: string;
  email: string;
  address: string;
  service_area: string;
  timezone: string;
  tax_rate_bps: number;
  tax_labor: boolean | string;
  updated_at: string | Date;
};

export async function getShop(): Promise<Shop> {
  try {
    const rows = await sql<ShopRow>(
      `select business_name, phone, email, address, service_area, timezone, tax_rate_bps, tax_labor, updated_at
       from shop where id = 1`,
    );
    const row = rows[0];
    if (!row) return DEFAULT_SHOP;
    return {
      businessName: row.business_name || "Odd Job Rob",
      phone: row.phone ?? "",
      email: row.email ?? "",
      address: row.address ?? "",
      serviceArea: row.service_area ?? "",
      timezone: row.timezone || "America/New_York",
      taxRateBps: Number(row.tax_rate_bps) || 0,
      taxLabor: asBool(row.tax_labor),
      updatedAt: asIso(row.updated_at) ?? "",
    };
  } catch {
    return DEFAULT_SHOP;
  }
}

export async function updateShop(input: {
  businessName: string;
  phone: string;
  email: string;
  address: string;
  serviceArea: string;
  taxRateBps: number;
  taxLabor: boolean;
}): Promise<void> {
  const name = cleanText(input.businessName, 120) || "Odd Job Rob";
  const tax = Math.min(2000, Math.max(0, Math.trunc(input.taxRateBps)));
  await sql(
    `update shop
     set business_name = $1, phone = $2, email = $3, address = $4, service_area = $5,
         tax_rate_bps = $6, tax_labor = $7, updated_at = now()
     where id = 1`,
    [
      name,
      cleanText(input.phone, 40),
      cleanText(input.email, 254),
      cleanText(input.address, 300),
      cleanText(input.serviceArea, 160),
      tax,
      input.taxLabor,
    ],
  );
}

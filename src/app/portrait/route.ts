import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await sql<{ photo: Uint8Array | Buffer | string | null; photo_type: string | null }>(
      "select photo, photo_type from shop where id = 1",
    );
    const row = rows[0];
    const type = row?.photo_type;
    if (row?.photo && (type === "image/jpeg" || type === "image/png" || type === "image/webp")) {
      const body = toBytes(row.photo);
      if (body) {
        return new Response(Buffer.from(body), {
          headers: {
            "content-type": type,
            "cache-control": "public, max-age=60",
            "x-content-type-options": "nosniff",
          },
        });
      }
    }
  } catch {
    // Fall through to the portrait shipped with the site.
  }
  const file = await readFile(path.join(process.cwd(), "public", "rob.jpg"));
  return new Response(file, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}

function toBytes(value: Uint8Array | Buffer | string): Uint8Array | null {
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
    return null;
  }
  return value;
}

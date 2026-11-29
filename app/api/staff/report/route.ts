import { NextRequest } from "next/server";
import { json, staffCall } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

const ALLOWED = ["status", "kind", "arrival_from", "arrival_to"];

export async function GET(req: NextRequest) {
  const params = new URLSearchParams();
  for (const [key, value] of new URL(req.url).searchParams) {
    if (!ALLOWED.includes(key) || value.length > 40) return json({ error: "Invalid filter." }, 400);
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return staffCall(req, `/staff/reports/pre-arrival${query ? `?${query}` : ""}`);
}

import { NextRequest } from "next/server";
import { json, rejectCrossSite, staffCall } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

// POST { action: "activate" | "deactivate" } or { action: "reset_password", new_password }
export async function POST(req: NextRequest, { params }: { params: Promise<{ email: string }> }) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const { email } = await params;
  if (!email || email.length > 254) return json({ error: "Invalid account." }, 400);
  const body = await req.json().catch(() => null);
  const target = encodeURIComponent(decodeURIComponent(email));
  if (body?.action === "activate" || body?.action === "deactivate") {
    return staffCall(req, `/staff/auth/users/${target}/active`, "POST", { active: body.action === "activate" });
  }
  if (body?.action === "reset_password" && typeof body.new_password === "string") {
    return staffCall(req, `/staff/auth/users/${target}/password`, "POST", { new_password: body.new_password });
  }
  return json({ error: "Unknown action." }, 400);
}

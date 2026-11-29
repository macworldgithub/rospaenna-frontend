import { NextRequest } from "next/server";
import { json, rejectCrossSite, staffCall } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return staffCall(req, "/staff/auth/users");
}

export async function POST(req: NextRequest) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.email !== "string" || typeof body.password !== "string" || !["admin", "staff"].includes(body.role)) {
    return json({ error: "Enter an email, a password and a role." }, 400);
  }
  return staffCall(req, "/staff/auth/users", "POST", { email: body.email, password: body.password, role: body.role });
}

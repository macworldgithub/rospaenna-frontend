import { NextRequest } from "next/server";
import { clearStaffCookie, json, rejectCrossSite, staffCall } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const body = await req.json().catch(() => null);
  if (typeof body?.current_password !== "string" || typeof body?.new_password !== "string") {
    return json({ error: "Enter your current and new password." }, 400);
  }
  const res = await staffCall(req, "/staff/auth/password", "POST", {
    current_password: body.current_password,
    new_password: body.new_password,
  });
  if (res.status === 200) clearStaffCookie(res); // all sessions end after a password change
  return res;
}

import { NextRequest } from "next/server";
import { bookingBackend, bookingError } from "@/lib/bookingBackend";
import { clientIp, json, rejectCrossSite, setStaffCookie } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Enter your email and password." }, 400);
  }
  if (typeof body.email !== "string" || typeof body.password !== "string" || body.password.length > 256) {
    return json({ error: "Enter your email and password." }, 400);
  }
  try {
    const data = await bookingBackend<{ token: string; email: string; role: string }>(
      "/staff/auth/login",
      { email: body.email.slice(0, 254), password: body.password },
      { "X-Client-IP": clientIp(req) },
      "POST"
    );
    const res = json({ email: data.email, role: data.role });
    setStaffCookie(res, data.token);
    return res;
  } catch (err: unknown) {
    const { error, status } = bookingError(err);
    return json({ error }, status || 502);
  }
}

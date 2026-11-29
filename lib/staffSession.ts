import { NextResponse } from "next/server";
import { bookingBackend, bookingError } from "@/lib/bookingBackend";
import { originFailure } from "@/lib/sameOrigin";

// Staff session token lives only in this HttpOnly cookie. Browser JavaScript never sees it.
export const STAFF_COOKIE = "rp_staff";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MAX_AGE_SECONDS = 60 * 60 * 8; // matches the backend 8-hour absolute limit
const NO_STORE = { "Cache-Control": "no-store" };

export function getStaffToken(req: Request): string | null {
  const match = new RegExp(`(?:^|;\\s*)${STAFF_COOKIE}=([^;]*)`).exec(req.headers.get("cookie") ?? "");
  const value = match?.[1];
  return value && TOKEN_PATTERN.test(value) ? value : null;
}

export function setStaffCookie(res: NextResponse, token: string) {
  res.cookies.set(STAFF_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearStaffCookie(res: NextResponse) {
  res.cookies.set(STAFF_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

// State-changing staff requests must come from this site (CSRF guard on top of SameSite=Strict).
export function rejectCrossSite(req: Request): NextResponse | null {
  return originFailure(req) ? json({ error: "Request blocked." }, 403) : null;
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || req.headers.get("x-real-ip") || "unknown").slice(0, 64);
}

// Calls the backend with the signed-in staff session. 401 clears the cookie.
export async function staffCall(
  req: Request,
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown
): Promise<NextResponse> {
  const token = getStaffToken(req);
  if (!token) return json({ error: "Sign in again." }, 401);
  try {
    const data = await bookingBackend(path, body, { "X-Staff-Session": token }, method);
    return json(data);
  } catch (err: unknown) {
    const { error, status } = bookingError(err);
    const res = json({ error }, status || 502);
    if (status === 401) clearStaffCookie(res);
    return res;
  }
}

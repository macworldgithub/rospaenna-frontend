import { NextRequest } from "next/server";
import { bookingBackend } from "@/lib/bookingBackend";
import { clearStaffCookie, getStaffToken, json, rejectCrossSite } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const token = getStaffToken(req);
  if (token) {
    try {
      await bookingBackend("/staff/auth/logout", {}, { "X-Staff-Session": token }, "POST");
    } catch {
      // The cookie is cleared below either way.
    }
  }
  const res = json({ signed_out: true });
  clearStaffCookie(res);
  return res;
}

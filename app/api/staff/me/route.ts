import { NextRequest } from "next/server";
import { staffCall } from "@/lib/staffSession";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return staffCall(req, "/staff/auth/me");
}

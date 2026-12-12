import { NextResponse } from "next/server";

export function verifyAdminRequest(request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "ADMIN_PASSWORD is not configured on the server" },
        { status: 500 }
      ),
    };
  }

  const provided = request.headers.get("x-admin-password") || "";
  if (provided !== expected) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { ok: true };
}

import { NextRequest, NextResponse } from "next/server";
import { accountClient } from "@/lib/reader/account";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const db = await accountClient(true);
  const result = code && db ? await db.auth.exchangeCodeForSession(code) : null;
  const next = result?.data.user?.email_confirmed_at ? "/library?login=success" : "/library?login=error";
  const response = new NextResponse(null, { status: 303, headers: { Location: next } });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

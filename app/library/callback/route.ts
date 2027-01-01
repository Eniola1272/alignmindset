import { NextRequest, NextResponse } from "next/server";
import { accountClient } from "@/lib/reader/account";
import { clubReturnCookie, validClubId } from "@/lib/reader/clubs";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const db = await accountClient(true);
  const result = code && db ? await db.auth.exchangeCodeForSession(code) : null;
  const back = request.cookies.get(clubReturnCookie)?.value;
  const next = !result?.data.user?.email_confirmed_at ? "/library?login=error" :
    validClubId(back) ? "/library/clubs#invite="+back :
    back === "clubs" ? "/library/clubs" : "/library?login=success";
  const response = new NextResponse(null, { status: 303, headers: { Location: next } });
  if (back) response.cookies.set(clubReturnCookie,"",{path:"/library",maxAge:0});
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

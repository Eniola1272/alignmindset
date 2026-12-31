import { NextRequest, NextResponse } from "next/server";
import { hasReaderAccess, readerCookie } from "@/lib/reader/access";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const value = `${params.get("order")}.${params.get("token")}`;
  const valid = await hasReaderAccess(value);
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: valid ? "/library/ask-for-help" : "/library?access=invalid" }
  });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (valid) {
    response.cookies.set(readerCookie, value, {
      path: "/library", httpOnly: true, sameSite: "lax",
      secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30
    });
  }
  return response;
}

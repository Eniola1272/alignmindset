import { NextResponse } from "next/server";
import { askForHelpFilePath, digitalProductsBucket } from "@/lib/book-delivery";
import { hasReaderAccess, ownsBook, readerCookie } from "@/lib/reader/access";
import { readerAccount } from "@/lib/reader/account";
import { createSupabaseServerClient } from "@/lib/supabase";

export async function GET() {
  const db = createSupabaseServerClient();
  if (!db || (!(await hasReaderAccess()) && !(await ownsBook((await readerAccount())?.email)))) {
    return new Response(null, { status: 403 });
  }
  const { data } = await db.storage.from(digitalProductsBucket)
    .createSignedUrl(askForHelpFilePath, 300);
  if (!data) return new Response(null, { status: 503 });
  return NextResponse.json({ url: data.signedUrl }, {
    headers: { "Cache-Control": "private, no-store" }
  });
}

export function DELETE() {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(readerCookie, "", { path: "/library", maxAge: 0 });
  return response;
}

import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { NextRequest } from "next/server";
import { askForHelpFilePath, digitalProductsBucket } from "@/lib/book-delivery";
import { createSupabaseServerClient } from "@/lib/supabase";
import { hasReaderAccess, ownsBook } from "@/lib/reader/access";
import { readerAccount } from "@/lib/reader/account";
import { validBatch } from "@/lib/reader/activity";
import { catalog } from "@/lib/reader/catalog";
import { personalId } from "@/lib/reader/personal";
import { audiobook } from "@/lib/reader/audio";

// Cache only edition metadata. The client cannot choose its own page limit or edition.
const paidEdition = unstable_cache(async () => {
  const db = createSupabaseServerClient();
  const result = await db?.storage.from(digitalProductsBucket).download(askForHelpFilePath);
  if (!result?.data) throw new Error("Book unavailable");
  const bytes = await result.data.arrayBuffer();
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.load(bytes, {updateMetadata: false});
  return { pages: pdf.getPageCount(), version: createHash("sha256").update(new Uint8Array(bytes)).digest("hex") };
}, ["reader-paid-edition"], { tags: ["ask-for-help-edition"], revalidate: 3600 });

export async function POST(request: NextRequest) {
  if (request.headers.get("content-type") !== "application/json") return new Response(null, {status: 415});
  const account = await readerAccount();
  if (!account) return new Response(null, {status: 401});
  const body = await request.json().catch(() => null);
  if (body?.user !== account.id || typeof body.book !== "string" || !validBatch(body.samples, Number.MAX_SAFE_INTEGER)) {
    return new Response(null, {status: 400});
  }
  const book = catalog(true).find(item => item.id === body.book);
  let edition = body.book + ":1";
  let pages = book?.pages;
  const audio = audiobook(body.book);
  if (audio) {
    if (!body.samples.every((sample: {mode:string}) => sample.mode === "listening")) {
      return new Response(null, {status:400});
    }
    pages = audio.pages;
  }
  if (personalId(body.book)) {
    const {data, error} = await account.db.from("reader_pdfs").select("pages")
      .eq("user_id", account.id).eq("book_id", body.book).eq("ready", true).maybeSingle();
    if (error || !data) return new Response(null, {status: error ? 503 : 403});
    pages = data.pages;
  }
  if (book?.kind === "purchase") {
    if (!(await ownsBook(account.email)) && !(await hasReaderAccess())) return new Response(null, {status: 403});
    const info = await paidEdition().catch(() => null);
    if (!info) return new Response(null, {status: 503});
    pages = info.pages;
    edition = book.id + ":" + info.version;
  }
  if (!pages || !validBatch(body.samples, pages)) return new Response(null, {status: 400});
  const db = createSupabaseServerClient();
  if (!db) return new Response(null, {status: 503});
  const { error } = await db.rpc("record_reader_activity", {
    p_user: account.id, p_edition: edition, p_samples: body.samples
  });
  return new Response(null, {status: error ? 503 : 204});
}

export async function GET(request: NextRequest) {
  const account = await readerAccount();
  if (!account || request.nextUrl.searchParams.get("user") !== account.id) {
    return new Response(null, {status: 401});
  }
  const days = [];
  const pageSize = 500;
  for (;;) {
    const {data, error} = await account.db.from("reader_days")
      .select("day,reading,listening,pages").eq("user_id", account.id).order("day", {ascending:false})
      .range(days.length, days.length + pageSize - 1);
    if (error) return new Response(null, {status: 503});
    days.push(...data);
    if (data.length < pageSize) break;
  }
  return Response.json(days, {headers: {"Cache-Control": "private, no-store"}});
}

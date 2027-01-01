import { NextRequest } from "next/server";
import { readerAccount } from "@/lib/reader/account";
import { pdfBucket, personalFormat, personalId, personalMime, validUpload } from "@/lib/reader/personal";
import { createSupabaseServerClient } from "@/lib/supabase";

type Context = { params: Promise<{id: string}> };
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

async function access(request: NextRequest, context: Context) {
  const {id} = await context.params;
  if (!personalId(id)) return null;
  const account = await readerAccount();
  if (!account || request.nextUrl.searchParams.get("user") !== account.id) return null;
  const db = createSupabaseServerClient();
  if (!db) return null;
  const user = account.id;
  return {id, user, db, path: user + "/" + id + "." + personalFormat(id), bucket: db.storage.from(pdfBucket)};
}

export async function GET(request: NextRequest, context: Context) {
  const auth = await access(request, context);
  if (!auth) return new Response(null, {status:401});
  const {db, id, user, bucket, path} = auth;
  const cover = request.nextUrl.searchParams.has("cover");
  const {data} = await db.from("reader_pdfs").select(cover ? "cover" : "book_id")
    .eq("user_id", user).eq("book_id", id).eq("ready", true).maybeSingle();
  if (!data) return new Response(null, {status:404});
  if (cover && "cover" in data) {
    return new Response(Buffer.from(data.cover.split(",")[1], "base64"), {
      headers: {...headers, "Content-Type":"image/jpeg", "X-Content-Type-Options":"nosniff"}
    });
  }
  const result = await bucket.createSignedUrl(path, 300);
  if (!result.data) return new Response(null, {status:503});
  return Response.json({url:result.data.signedUrl}, {headers});
}

export async function POST(request: NextRequest, context: Context) {
  if (request.headers.get("content-type") !== "application/json") return new Response(null, {status:415});
  const auth = await access(request, context);
  if (!auth) return new Response(null, {status:401});
  const {db, id, user, bucket, path} = auth;
  const input = await request.json().catch(() => null);
  const table = db.from("reader_pdfs");
  if (input?.action === "prepare" && validUpload(input.book) && input.book.id === id) {
    const {title, author, pages, bytes, cover} = input.book;
    const {error} = await table.insert({user_id:user, book_id:id, title, author, pages, bytes, cover});
    if (error?.code === "P0001") return new Response(null, {status:413});
    if (error && error.code !== "23505") return new Response(null, {status:503});
    if (error) {
      const {data} = await table.select("ready,bytes").eq("user_id",user).eq("book_id",id).maybeSingle();
      if (!data || data.bytes !== bytes) return new Response(null, {status:409});
      if (data.ready) return Response.json({ready:true}, {headers});
      // A previous upload may have finished just before the browser disconnected.
      if ((await bucket.info(path)).data) return Response.json({uploaded:true}, {headers});
    }
    const signed = await bucket.createSignedUploadUrl(path, {upsert:false});
    if (!signed.data) return new Response(null, {status:503});
    return Response.json({path, token:signed.data.token}, {headers});
  }
  if (input?.action !== "finish") return new Response(null, {status:400});
  const {data} = await bucket.info(path);
  const size = data?.size ?? data?.metadata?.size;
  if (!size || (data?.contentType ?? data?.metadata?.mimetype) !== personalMime(id)) {
    return new Response(null, {status:409});
  }
  const result = await table.update({ready:true}).eq("user_id",user).eq("book_id",id)
    .eq("bytes",size).select("book_id").maybeSingle();
  return new Response(null, {status:result.data ? 204 : 409});
}

export async function DELETE(request: NextRequest, context: Context) {
  if (request.headers.get("content-type") !== "application/json") return new Response(null, {status:415});
  const auth = await access(request, context);
  if (!auth) return new Response(null, {status:401});
  const {db, id, user, bucket, path} = auth;
  const {error} = await bucket.remove([path]);
  if (error) return new Response(null, {status:503});
  const result = await db.from("reader_pdfs").delete().eq("user_id",user).eq("book_id",id);
  return new Response(null, {status:result.error ? 503 : 204});
}

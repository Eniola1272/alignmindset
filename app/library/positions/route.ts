import { NextRequest } from "next/server";
import { readerAccount } from "@/lib/reader/account";
import { catalog } from "@/lib/reader/catalog";
import { validSave, type Pending } from "@/lib/reader/positions";
import { personalId } from "@/lib/reader/personal";
import { audiobook } from "@/lib/reader/audio";

export async function POST(request: NextRequest) {
  if (request.headers.get("content-type") !== "application/json") return new Response(null, {status: 415});
  const account = await readerAccount();
  if (!account) return new Response(null, {status: 401});
  const body = await request.json().catch(() => null);
  if (!body || account.id !== body.user || !validSave(body.save) ||
      JSON.stringify(body.save.position).length > 50000) {
    return new Response(null, {status: 400});
  }
  const { position, revision, base }: Pending = body.save;
  const { db, id } = account;
  const audio = audiobook(body.book);
  if (audio) {
    if ([position,...position.marks].some(p => p.page >= audio.pages || p.sentence > audio.duration)) {
      return new Response(null, {status:400});
    }
  } else if (personalId(body.book)) {
    const {data: pdf} = await db.from("reader_pdfs").select("pages")
      .eq("user_id",id).eq("book_id",body.book).eq("ready",true).maybeSingle();
    if (!pdf) return new Response(null, {status:404});
    if (position.page >= pdf.pages || position.marks.some(mark => mark.page >= pdf.pages)) {
      return new Response(null, {status:400});
    }
  } else if (!catalog(true).some(b => b.id === body.book)) {
    return new Response(null, {status:400});
  }
  const table = db.from("reader_positions");
  // Compare and write in one database operation, including concurrent first saves.
  const write = base
    ? table.update({position, revision}).eq("user_id", id).eq("book_id", body.book).eq("revision", base)
    : table.insert({user_id: id, book_id: body.book, position, revision});
  const { data, error } = await write.select("revision").maybeSingle();
  if (data) return new Response(null, {status: 204});
  if (error && error.code !== "23505") return new Response(null, {status: 503});

  const current = await db.from("reader_positions").select("position,revision")
    .eq("user_id", id).eq("book_id", body.book).maybeSingle();
  if (!current.data) return new Response(null, {status: 503});
  if (current.data.revision === revision) return new Response(null, {status: 204});
  return Response.json(current.data, {status: 409, headers: {"Cache-Control": "private, no-store"}});
}

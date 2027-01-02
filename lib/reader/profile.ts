import "server-only";
import { readerAccount } from "./account";
import { ownsBook } from "./access";
import { validRecord } from "./model";
import { cloudBook } from "./personal";
import type { ReaderProfile } from "./positions";

export async function loadProfile(account?: Awaited<ReturnType<typeof readerAccount>>): Promise<ReaderProfile | null> {
  if (account === undefined) account = await readerAccount();
  if (!account) return null;
  const { db, id, email } = account;
  const [ownsPurchase, { data, error }, pdfs] = await Promise.all([
    ownsBook(email),
    db.from("reader_positions").select("book_id, position, revision")
      .eq("user_id", id),
    db.from("reader_pdfs").select("book_id,title,author,pages")
      .eq("user_id", id).eq("ready", true).order("created_at", {ascending:false})
  ]);
  const positions = error ? null : Object.fromEntries((data ?? [])
    .filter(row => validRecord(row.position))
    .map(({book_id, position, revision}) => [book_id, { position, revision }]));
  return { id, email, identity: account.identity, positions, ownsPurchase,
    pdfs: pdfs.error ? null : pdfs.data.map(row => cloudBook(row, id)) };
}

import "server-only";
import { readerAccount } from "./account";
import { ownsBook } from "./access";
import { validRecord } from "./model";
import { catalog } from "./catalog";
import type { ReaderProfile } from "./positions";

export async function loadProfile(): Promise<ReaderProfile | null> {
  const account = await readerAccount();
  if (!account) return null;
  const { db, id, email } = account;
  const [ownsPurchase, { data, error }] = await Promise.all([
    ownsBook(email),
    db.from("reader_positions").select("book_id, position, revision")
      .eq("user_id", id).in("book_id", catalog(true).map(b => b.id))
  ]);
  const positions = error ? null : Object.fromEntries((data ?? [])
    .filter(row => validRecord(row.position))
    .map(({book_id, position, revision}) => [book_id, { position, revision }]));
  return { id, email, positions, ownsPurchase };
}

import "server-only";
import { cookies } from "next/headers";
import { askForHelpBook } from "@/lib/book-bundle";
import { isValidBookDownloadToken } from "@/lib/book-delivery";
import { createSupabaseServerClient } from "@/lib/supabase";

export const readerCookie = "align_reader_order";

export async function ownsBook(verifiedEmail?: string) {
  if (!verifiedEmail) return false;
  const db = createSupabaseServerClient();
  if (!db) return false;
  const { data } = await db.from("book_orders").select("id")
    .eq("status", "paid").eq("product_slug", askForHelpBook.slug)
    .eq("customer_email", verifiedEmail).limit(1);
  return Boolean(data?.length);
}

export async function hasReaderAccess(claim?: string) {
  const value = claim ?? (await cookies()).get(readerCookie)?.value ?? "";
  const [id, token] = value.split(".");
  if (!/^[\da-f-]{36}\.[\w-]{43}$/i.test(value)) return false;
  const db = createSupabaseServerClient();
  if (!db) return false;
  const { data } = await db.from("book_orders")
    .select("id,tx_ref,customer_email")
    .eq("id", id).eq("status", "paid").eq("product_slug", askForHelpBook.slug)
    .maybeSingle();
  return !!data && isValidBookDownloadToken(data, token);
}

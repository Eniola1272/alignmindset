import "server-only";
import { cookies } from "next/headers";
import { readerClient, readerSession } from "./session";

export async function accountClient(writable = false) {
  const jar = await cookies();
  return readerClient({
    getAll: () => jar.getAll(),
    // Server components are read-only. Middleware handles refresh on those requests.
    setAll: writable ? changes => {
      for (const {name, value, options} of changes) jar.set(name, value, options);
    } : undefined
  });
}

export async function readerAccount() {
  const jar = await cookies();
  if (!jar.getAll().some(({name}) => name === readerSession || name.startsWith(readerSession + "."))) return null;
  const db = await accountClient();
  if (!db) return null;
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at || !user.email) return null;
  return {db, id: user.id, email: user.email.toLowerCase()};
}

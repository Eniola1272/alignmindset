"use server";

import { cookies, headers } from "next/headers";
import { accountClient, readerAccount } from "@/lib/reader/account";
import { validSettings, type ReaderSettings } from "@/lib/reader/dashboard";
import { readerCookie } from "@/lib/reader/access";
import { readerSession } from "@/lib/reader/session";
import { site } from "@/lib/site";

export async function saveReaderSettings(user: string, settings: ReaderSettings) {
  const account = await readerAccount();
  if (!account || account.id !== user || !validSettings(settings)) return false;
  const {error} = await account.db.from("reader_profiles").upsert({
    user_id: account.id, display_name: settings.display_name.trim(), daily_minutes: settings.daily_minutes
  });
  return !error;
}

export async function signInReader(method: "google" | "email", email: string) {
  const db = await accountClient(true);
  if (!db) return { error: "Reader sign-in is not configured yet." };
  const origin = process.env.NODE_ENV === "development" ? (await headers()).get("origin") : site.url;
  const redirectTo = new URL("/library/callback", origin || site.url).href;
  if (method === "google") {
    const { data, error } = await db.auth.signInWithOAuth({
      provider: "google", options: { redirectTo, skipBrowserRedirect: true }
    });
    return error ? { error: "Could not start Google sign-in." } : { url: data.url };
  }
  if (method !== "email" || typeof email !== "string" || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return { error: "Enter a valid email address." };
  }
  const { error } = await db.auth.signInWithOtp({
    email: email.trim().toLowerCase(), options: { emailRedirectTo: redirectTo }
  });
  return error ? { error: error.status === 429 ? "Please wait before requesting another link." :
    "Could not send the sign-in link. Try again later." } : { sent: true };
}

export async function signOutReader() {
  const db = await accountClient(true);
  await db?.auth.signOut({ scope: "local" });
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name === readerCookie || name.startsWith(readerSession)) {
      jar.set(name, "", { path: "/library", maxAge: 0 });
    }
  }
}

"use server";

import { cookies, headers } from "next/headers";
import { accountClient, readerAccount } from "@/lib/reader/account";
import { validSettings, type ReaderSettings } from "@/lib/reader/dashboard";
import { readerCookie } from "@/lib/reader/access";
import { readerSession } from "@/lib/reader/session";
import { site } from "@/lib/site";
import { validAlias } from "@/lib/reader/leaderboard";
import { dayKey } from "@/lib/reader/activity";
import { validTarget, weekStart } from "@/lib/reader/challenges";
import { clubReturnCookie, readerReturnPath, validClubId } from "@/lib/reader/clubs";

export async function changeChallenge(user: string, week: string, target: number | null) {
  if (target !== null && !validTarget(target)) return "Choose a weekly challenge.";
  if (week !== weekStart(dayKey(Date.now()))) return "A new week has started. Refresh to join.";
  const account = await readerAccount();
  if (!account || account.id !== user) return "Your account changed. Please sign in again.";
  const table = account.db.from("reader_challenges");
  const {error} = target === null
    ? await table.delete().eq("user_id",account.id).eq("week",week)
    : await table.upsert({user_id:account.id, week, target});
  if (error) return "Could not update your challenge. Please try again.";
  return null;
}

export async function updateParticipation(user:string, alias:string | null) {
  if (alias !== null && !validAlias(alias)) return "Choose a valid alias.";
  const account = await readerAccount();
  if (!account || user !== account.id) return "Your account changed. Reload the page and sign in again.";
  const table = account.db.from("reader_competitors");
  const {error} = alias === null
    ? await table.delete().eq("user_id",account.id)
    : await table.upsert({user_id:account.id,alias});
  if (error?.code === "23505") return "That alias is taken. Try another one.";
  if (error) return "Could not update your participation. Please try again.";
  return null;
}

export async function saveReaderSettings(user: string, settings: ReaderSettings) {
  const account = await readerAccount();
  if (!account || account.id !== user || !validSettings(settings)) return false;
  const {error} = await account.db.from("reader_profiles").upsert({
    user_id: account.id, display_name: settings.display_name.trim(), daily_minutes: settings.daily_minutes
  });
  return !error;
}

export async function signInReader(method: "google" | "email", email: string, clubInvite?: string, path?: string) {
  const db = await accountClient(true);
  if (!db) return { error: "Reader sign-in is not configured yet." };
  const origin = process.env.NODE_ENV === "development" ? (await headers()).get("origin") : site.url;
  const redirectTo = new URL("/library/callback", origin || site.url).href;
  // Keep the invitation out of the provider redirect and return only to a fixed reader route.
  const back = validClubId(clubInvite) ? clubInvite : readerReturnPath(path);
  (await cookies()).set(clubReturnCookie, back, {
    path:"/library", httpOnly:true, sameSite:"lax", secure:process.env.NODE_ENV === "production",
    maxAge:back === "/library?login=success" ? 0 : 3600
  });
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
    if (name === readerCookie || name === clubReturnCookie || name.startsWith(readerSession)) {
      jar.set(name, "", { path: "/library", maxAge: 0 });
    }
  }
}

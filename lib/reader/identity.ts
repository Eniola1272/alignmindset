import type { User } from "@supabase/supabase-js";

export type ReaderIdentity = { name: string; photo: string | null; initials: string };

// Provider metadata is for display only. Never load arbitrary user-supplied URLs.
function googlePhoto(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && /^lh\d+\.googleusercontent\.com$/.test(url.hostname)
        && !url.username && !url.password && !url.port && url.pathname !== "/") return url.href;
  } catch { /* No usable photo. */ }
  return null;
}

export function readerIdentity(user: Pick<User, "identities" | "user_metadata" | "email">): ReaderIdentity {
  const google = user.identities?.find(identity => identity.provider === "google")?.identity_data;
  const metadata = user.user_metadata;
  const photo = [google?.picture, google?.avatar_url, metadata?.picture, metadata?.avatar_url]
    .map(googlePhoto).find(Boolean) ?? null;
  const raw = [google?.full_name, google?.name, metadata?.full_name, metadata?.name]
    .find(value => typeof value === "string" && value.trim());
  const name = raw?.trim().slice(0, 100) ?? "";
  const words = (name || user.email?.split("@")[0] || "Reader").split(/[\s._-]+/).filter(Boolean);
  const initials = [words[0], words.length > 1 ? words.at(-1) : ""]
    .map(part => Array.from(part || "")[0]).join("").toUpperCase() || "R";
  return {name, photo, initials};
}

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";

export const readerSession = "align_reader_session";

export function readerClient(cookies: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, {
    cookies,
    cookieOptions: {
      name: readerSession,
      path: "/library",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true
    }
  });
}

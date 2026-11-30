import crypto from "crypto";
import { createSupabaseServerClient } from "@/lib/supabase";

const SECRET =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.RESEND_API_KEY ||
  "align-mindset-unsubscribe-key-salt";

/**
 * Creates a tamper-proof unsubscribe token for an email address.
 */
export function createUnsubscribeToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  const signature = crypto
    .createHmac("sha256", SECRET)
    .update(normalized)
    .digest("hex")
    .slice(0, 32);
  const payload = Buffer.from(normalized, "utf8").toString("base64url");
  return `${payload}.${signature}`;
}

/**
 * Verifies a token and returns the email if valid, or null if tampered with.
 */
export function verifyUnsubscribeToken(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, signature] = parts;
    if (!payload || !signature) return null;

    const email = Buffer.from(payload, "base64url").toString("utf8");
    const expected = crypto
      .createHmac("sha256", SECRET)
      .update(email)
      .digest("hex")
      .slice(0, 32);

    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");

    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      return email;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Marks a subscriber as unsubscribed in Supabase.
 */
export async function unsubscribeSubscriber(email: string): Promise<{ ok: boolean; message: string }> {
  const normalized = email.trim().toLowerCase();
  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return { ok: false, message: "Database not configured." };
  }

  const { error } = await supabase
    .from("subscribers")
    .update({
      newsletter_opt_in: false,
      status: "unsubscribed"
    })
    .eq("email", normalized);

  if (error) {
    return { ok: false, message: error.message };
  }

  return { ok: true, message: `You have been unsubscribed.` };
}

/**
 * Re-subscribes an email if they clicked unsubscribe by accident.
 */
export async function resubscribeSubscriber(email: string): Promise<{ ok: boolean; message: string }> {
  const normalized = email.trim().toLowerCase();
  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return { ok: false, message: "Database not configured." };
  }

  const { error } = await supabase
    .from("subscribers")
    .update({
      newsletter_opt_in: true,
      status: "active"
    })
    .eq("email", normalized);

  if (error) {
    return { ok: false, message: error.message };
  }

  return { ok: true, message: `Welcome back! You are re-subscribed.` };
}

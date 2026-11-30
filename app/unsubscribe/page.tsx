import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { verifyUnsubscribeToken, unsubscribeSubscriber, resubscribeSubscriber } from "@/lib/unsubscribe";

export const metadata: Metadata = {
  title: "Unsubscribe — Align Mindset Initiative",
  description: "Manage your email subscription preferences for Align Mindset Initiative."
};

type UnsubscribePageProps = {
  searchParams: Promise<{
    token?: string;
    email?: string;
    resubscribed?: string;
  }>;
};

export default async function UnsubscribePage({ searchParams }: UnsubscribePageProps) {
  const params = await searchParams;
  const token = params.token;
  const isResubscribed = params.resubscribed === "1";

  // Verify token if present
  const verifiedEmail = token ? verifyUnsubscribeToken(token) : null;
  const targetEmail = verifiedEmail || params.email || "";

  let unsubscribeSuccess = false;
  let statusMessage = "";

  if (verifiedEmail && !isResubscribed) {
    const res = await unsubscribeSubscriber(verifiedEmail);
    unsubscribeSuccess = res.ok;
    statusMessage = res.message;
  }

  async function handleManualUnsubscribe(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim();
    if (!email) return;
    await unsubscribeSubscriber(email);
  }

  async function handleResubscribe(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim();
    if (!email) return;
    await resubscribeSubscriber(email);
  }

  return (
    <div className="editorialLandingPage" style={{ minHeight: "80vh", display: "grid", placeItems: "center", padding: "64px 20px" }}>
      <div
        style={{
          width: "100%",
          maxWidth: "520px",
          background: "#fffcf5",
          border: "1px solid var(--line)",
          padding: "44px 36px",
          boxShadow: "8px 10px 0 #ded9cb"
        }}
      >
        <span className="eyebrow" style={{ marginBottom: "16px" }}>SUBSCRIPTION PREFERENCES</span>

        {isResubscribed ? (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--forest)", marginBottom: "12px" }}>
              <CheckCircle2 size={24} style={{ color: "#2e8b57" }} />
              <h1 style={{ fontFamily: "var(--serif)", fontSize: "28px", margin: 0 }}>You are subscribed!</h1>
            </div>
            <p style={{ color: "var(--muted)", fontSize: "15px", lineHeight: "1.7", margin: "0 0 28px" }}>
              Welcome back to Align Mindset. We&apos;ll keep sending you practical notes, useful frameworks, and honest ideas.
            </p>
            <Link href="/" className="btn btn-dark" style={{ width: "100%", justifyContent: "center" }}>
              <span>Return to Homepage</span>
              <span className="arrow">&rarr;</span>
            </Link>
          </div>
        ) : unsubscribeSuccess ? (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--forest)", marginBottom: "12px" }}>
              <CheckCircle2 size={24} style={{ color: "var(--gold)" }} />
              <h1 style={{ fontFamily: "var(--serif)", fontSize: "28px", margin: 0 }}>You have been unsubscribed</h1>
            </div>
            <p style={{ color: "var(--muted)", fontSize: "15px", lineHeight: "1.7", margin: "0 0 24px" }}>
              We&apos;ve removed <strong style={{ color: "var(--ink)" }}>{verifiedEmail}</strong> from our newsletter broadcast list. You won&apos;t receive further broadcast emails from us.
            </p>

            <div style={{ borderTop: "1px solid var(--line)", paddingTop: "20px", marginTop: "24px" }}>
              <p style={{ fontSize: "13px", color: "var(--muted)", marginBottom: "14px" }}>
                Did you click this link by accident?
              </p>
              <form action={handleResubscribe}>
                <input type="hidden" name="email" value={verifiedEmail || ""} />
                <button
                  type="submit"
                  className="btn btn-outline"
                  style={{ width: "100%", justifyContent: "center", minHeight: "44px" }}
                >
                  <span>Re-subscribe {verifiedEmail}</span>
                </button>
              </form>
            </div>

            <div style={{ marginTop: "24px", textAlign: "center" }}>
              <Link href="/" style={{ fontSize: "12.5px", color: "var(--muted)", textDecoration: "underline" }}>
                Return to Align Mindset home
              </Link>
            </div>
          </div>
        ) : (
          <div>
            <h1 style={{ fontFamily: "var(--serif)", fontSize: "28px", margin: "0 0 12px", color: "var(--forest)" }}>
              Unsubscribe from updates
            </h1>
            <p style={{ color: "var(--muted)", fontSize: "14.5px", lineHeight: "1.65", margin: "0 0 24px" }}>
              Enter your email address below to unsubscribe from Align Mindset Initiative broadcasts.
            </p>

            <form action={handleManualUnsubscribe} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <input
                name="email"
                type="email"
                placeholder="Your email address"
                required
                defaultValue={targetEmail}
                style={{
                  height: "46px",
                  padding: "0 16px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  fontSize: "14px",
                  borderRadius: 0
                }}
              />
              <button
                type="submit"
                className="btn btn-dark"
                style={{ width: "100%", justifyContent: "center" }}
              >
                <span>Unsubscribe</span>
                <span className="arrow">&rarr;</span>
              </button>
            </form>

            <div style={{ marginTop: "24px", textAlign: "center" }}>
              <Link href="/" style={{ fontSize: "12.5px", color: "var(--muted)", textDecoration: "underline" }}>
                Return to Align Mindset home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

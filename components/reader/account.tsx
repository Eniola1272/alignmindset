"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Mail, UserRound, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { signInReader } from "@/app/library/actions";
import s from "./reader.module.css";

export function SignIn({login, clubInvite}: {login?: string; clubInvite?: string}) {
  const path = usePathname();
  const modal = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!login || !new URLSearchParams(location.search).has("login")) return;
    window.history.replaceState(window.history.state, "", "/library");
    setError("Sign-in didn't finish. Request a new link and open it in this browser, or try Google again.");
    modal.current?.showModal();
  }, [login]);

  async function run(action: "google" | "email") {
    setBusy(action);
    setError("");
    try {
      const result = await signInReader(action, email, clubInvite, path);
      if (result.error) setError(result.error);
      else if (result.url) {
        window.location.assign(result.url);
        return;
      } else setSent(true);
    } catch {
      setError("We couldn't finish that. Check your connection and try again.");
    }
    setBusy("");
  }

  return <>
    <button className={s.account} title="Sign in" aria-label="Sign in" aria-haspopup="dialog"
      onClick={() => modal.current?.showModal()}>
      <UserRound size={17}/><span>Sign in</span>
    </button>
    <dialog ref={modal} className={s.auth} aria-labelledby="account-heading"
      onClick={e => {if (e.target === modal.current) modal.current.close();}}>
      <div>
        <button className={s.dismiss} title="Close" onClick={() => modal.current?.close()}><X size={20}/></button>
        <BookOpen size={28} color="#ab7923"/>
        <h2 id="account-heading">{sent ? "Check your inbox" : "Sign in to Align Reader"}</h2>
        {sent ? <>
          <p>Open the link sent to <strong>{email}</strong> in this browser to finish signing in.</p>
          <button className={s.secondary} onClick={() => setSent(false)}>Use another email</button>
        </> : <>
          <p>Pick up where you left off on any device. Use your checkout email to find your purchases.</p>
          <button className={s.secondary} disabled={!!busy} onClick={() => run("google")}>
            {busy === "google" ? "Connecting..." : "Continue with Google"}
          </button>
          <div className={s.divider}>or</div>
          <form onSubmit={e => {e.preventDefault(); void run("email");}}>
            <label>Email address
              <input type="email" required autoComplete="email" disabled={!!busy} placeholder="you@example.com"
                value={email} onChange={e => setEmail(e.target.value)}/>
            </label>
            <button className={s.primary} disabled={!!busy} type="submit">
              <Mail size={17}/>{busy === "email" ? "Sending..." : "Email me a sign-in link"}
            </button>
          </form>
        </>}
        {error && <p className={s.failure} role="alert">{error}</p>}
      </div>
    </dialog>
  </>;
}

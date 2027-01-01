"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Cloud, CloudOff, LogOut, Mail, UserRound, X } from "lucide-react";
import { signInReader, signOutReader } from "@/app/library/actions";
import { useToast } from "@/components/toast-provider";
import { readState, type Book } from "@/lib/reader/model";
import type { ReaderProfile } from "@/lib/reader/positions";
import { resume } from "@/lib/reader/sync";
import s from "./reader.module.css";

type Props = {
  profile: ReaderProfile | null;
  login?: string;
  clubInvite?: string;
  books: Book[];
  autoSync?: boolean;
  onSyncChange?: (enabled: boolean) => void;
};

export function Account({profile, login, books, autoSync, onSyncChange, clubInvite}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [imports, setImports] = useState<Book[]>([]);
  const [guestPdfs, setGuestPdfs] = useState<Book[]>([]);
  const {showToast} = useToast();

  useEffect(() => {
    if (profile?.positions) {
      setImports(books.filter(b => {
        const guest = readState(b.id);
        const account = resume(b.id,profile);
        return (guest.updated || guest.onShelf) && !account.updated && account.onShelf === undefined;
      }));
    }
    const params = new URLSearchParams(location.search);
    if (!login || !params.has("login")) return;
    window.history.replaceState(window.history.state, "", "/library");
    if (login === "success" && profile) {
      showToast({message: "Signed in to Align Reader.", tone: "success"});
    } else {
      setError("Sign-in didn't finish. Request a new link and open it in this browser, or try Google again.");
      modal.current?.showModal();
    }
  }, [books, profile, login, showToast]);

  async function showGuestPdfs() {
    setBusy("guest");
    try {
      const {localBooks} = await import("@/lib/reader/pdf");
      const titles = await localBooks();
      if (!titles.length) setError("No guest PDFs or EPUBs found in this browser.");
      else setGuestPdfs(titles);
    } catch { setError("Could not read the guest shelf."); }
    finally { setBusy(""); }
  }

  async function copyGuest(book: Book) {
    if (!profile || !confirm(`Sync "${book.title}" to ${profile.email}? The guest copy will remain on this device.`)) return;
    setBusy(book.id);
    try {
      const {uploadBook} = await import("@/lib/reader/pdf");
      await uploadBook(book, profile.id, true);
      window.location.replace("/library");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sync this book.");
      setBusy("");
    }
  }

  async function run(action: "google" | "email" | "signout" | "import") {
    setBusy(action);
    setError("");
    try {
      if (action === "signout") {
        await signOutReader();
        window.location.replace("/library");
        return;
      }
      if (action === "import") {
        if (!profile) return;
        for (const book of imports) {
          const response = await fetch("/library/positions", {
            method: "POST", headers: {"Content-Type": "application/json"},
            body: JSON.stringify({user: profile.id, book: book.id,
              save: {position: readState(book.id), base: null, revision: crypto.randomUUID()}})
          });
          if (!response.ok && response.status !== 409) throw new Error();
        }
        window.location.replace("/library");
        return;
      }
      const result = await signInReader(action, email, clubInvite);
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

  const label = profile ? "Reader account" : "Sign in";
  return <>
    <button className={s.account} title={label} aria-label={label} aria-haspopup="dialog"
      onClick={() => modal.current?.showModal()}>
      {profile ? profile.email[0].toUpperCase() : <><UserRound size={17}/><span>Sign in</span></>}
    </button>
    <dialog ref={modal} className={s.auth} aria-labelledby="account-heading"
      onClick={e => {if (e.target === modal.current) modal.current.close();}}>
      <div>
        <button className={s.dismiss} title="Close" onClick={() => modal.current?.close()}><X size={20}/></button>
        <BookOpen size={28} color="#ab7923"/>
        <h2 id="account-heading">{profile ? "Reader account" : sent ? "Check your inbox" : "Sign in to Align Reader"}</h2>
        {profile ? <>
          <p>{profile.email}</p>
          <p className={s.cloud}>{profile.positions ? <Cloud size={18}/> : <CloudOff size={18}/>}
            {profile.positions ? "Reading progress sync enabled" : "Cloud sync unavailable"}</p>
          {profile.pdfs && onSyncChange && <label className={s.autoSync}>
            <input type="checkbox" checked={autoSync} onChange={e => onSyncChange(e.target.checked)}/>
            Sync new PDFs and EPUBs across devices
          </label>}
          {profile.pdfs && (guestPdfs.length ? guestPdfs.map(book =>
            <button key={book.id} className={s.secondary} disabled={!!busy} onClick={() => copyGuest(book)}>
              {busy === book.id ? "Syncing..." : "Sync: " + book.title}
            </button>) :
            <button className={s.secondary} disabled={!!busy} onClick={showGuestPdfs}>Import guest PDFs and EPUBs</button>)}
          {imports.length > 0 && <>
            <p>Keep your guest progress and bookmarks for {imports.length} more {imports.length === 1 ? "title" : "titles"} in this account?</p>
            <button className={s.primary} disabled={!!busy} onClick={() => run("import")}>
              {busy === "import" ? "Importing..." : "Import guest progress"}
            </button>
          </>}
          <button className={s.secondary} disabled={!!busy} onClick={() => run("signout")}>
            <LogOut size={17}/>{busy === "signout" ? "Signing out..." : "Sign out"}
          </button>
        </> : sent ? <>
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

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Cloud, CloudOff, Flame, Import, LockKeyhole, LogOut, Target, Trophy } from "lucide-react";
import { saveReaderSettings, signOutReader } from "@/app/library/actions";
import { useToast } from "@/components/toast-provider";
import { audiobooks } from "@/lib/reader/audio";
import { dashboard, defaults, guestSettings, guestSettingsKey, validSettings, type ReaderSettings } from "@/lib/reader/dashboard";
import { readState, type Book } from "@/lib/reader/model";
import type { ReaderProfile } from "@/lib/reader/positions";
import { importableProgress } from "@/lib/reader/sync";
import { SignIn } from "./account";
import { Avatar } from "./reader-header";
import { useAutoSync } from "./use-auto-sync";
import { duration, useReadingDays } from "./use-reading-days";
import s from "./profile.module.css";

function ReadingSummary({user, minutes}: {user?: string; minutes?: number}) {
  const {days, today, failed, retry} = useReadingDays(user);
  const stats = days && today ? dashboard(days, today, minutes ?? defaults.daily_minutes) : null;
  return <section className={s.summary} aria-label="Reading summary">
    {failed ? <p role="alert">Activity unavailable. <button onClick={retry}>Try again</button></p> :
      !stats ? <p role="status">Loading activity...</p> : <dl>
        <div><dt><Target/>Today</dt><dd>{duration(stats.seconds)}{minutes && <small> / {minutes} min</small>}</dd></div>
        <div><dt><Flame/>Streak</dt><dd>{stats.streak} <small>{stats.streak === 1 ? "day" : "days"}</small></dd></div>
        <div><dt><Trophy/>Points</dt><dd>{stats.points.toLocaleString()}</dd></div>
      </dl>}
    <Link href="/library/activity" prefetch={false}>View activity <ArrowRight size={16}/></Link>
  </section>;
}

type Props = {profile: ReaderProfile | null; initial: ReaderSettings | null; titles: string[]};

export function Profile({profile, initial, titles}: Props) {
  const router = useRouter();
  const {showToast} = useToast();
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState("");
  const [files, setFiles] = useState<Book[]>([]);
  const [imports, setImports] = useState<string[]>([]);
  const {enabled, change} = useAutoSync(profile?.id);

  useEffect(() => {
    if (!profile) setSaved(guestSettings());
    else setImports(importableProgress([...titles, ...audiobooks.map(book => book.id)], profile));
  }, [profile, titles]);

  async function run(key:string, action:() => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try { await action(); }
    catch (error) {
      showToast({tone:"error",message:error instanceof Error && key.startsWith("file:")
        ? error.message : "Could not finish that. Check your connection and try again."});
    } finally { setBusy(""); }
  }

  async function save(form: FormData) {
    const next = {display_name:String(form.get("name")).trim(), daily_minutes:Number(form.get("minutes"))};
    if (!validSettings(next)) return;
    if (!profile) localStorage.setItem(guestSettingsKey, JSON.stringify(next));
    else if (!await saveReaderSettings(profile.id, next)) {
      showToast({tone:"error", message:"Could not save your profile. Check you're still signed in and try again."});
      return;
    }
    setSaved(next);
    if (profile) router.refresh();
    showToast({tone:"success", message:profile ? "Profile saved." : "Profile saved in this browser."});
  }

  async function showFiles() {
    const {localBooks} = await import("@/lib/reader/pdf");
    const books = await localBooks();
    if (!books.length) showToast({message:"No guest PDFs or EPUBs found in this browser."});
    setFiles(books);
  }

  async function copyGuest(book: Book) {
    if (!profile || !confirm(`Sync "${book.title}" to ${profile.email}? The guest copy will remain on this device.`)) return;
    const {uploadBook} = await import("@/lib/reader/pdf");
    await uploadBook(book, profile.id, true);
    setFiles(old => old.filter(item => item.id !== book.id));
    showToast({tone:"success", message:"Book synced to your library."});
    router.refresh();
  }

  async function importProgress() {
    if (!profile) return;
    for (const book of imports) {
      const response = await fetch("/library/positions", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({user: profile.id, book,
          save: {position: readState(book), base: null, revision: crypto.randomUUID()}})
      });
      if (!response.ok && response.status !== 409) throw new Error();
    }
    setImports([]);
    router.refresh();
    showToast({tone:"success", message:"Guest progress imported. Existing account progress was kept."});
  }

  const name = saved?.display_name || profile?.identity.name || (profile ? "My profile" : "Guest reader");
  return <div className={s.page}>
    <div className={s.identity}>
      <Avatar identity={profile?.identity} large/>
      <div>
        <strong><LockKeyhole size={14}/>{profile ? "Private profile" : "This browser only"}</strong>
        <h1>{name}</h1>
        {profile ? <p>{profile.email}</p> : <SignIn/>}
      </div>
    </div>
    <ReadingSummary user={profile?.id} minutes={saved?.daily_minutes}/>
    <div className={s.layout}>
      <section>
        <h2>Reading preferences</h2>
        {saved ? <form key={JSON.stringify(saved)} onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void run("save", () => save(form));
        }}>
          <label>Display name
            <input name="name" autoComplete="nickname" maxLength={40}
              placeholder={profile?.identity.name || "Optional"} disabled={busy === "save"} defaultValue={saved.display_name}/>
          </label>
          <label>Daily goal
            <span className={s.minutes}>
              <input name="minutes" type="number" inputMode="numeric" min={1} max={240}
                required disabled={busy === "save"} defaultValue={saved.daily_minutes} aria-label="Daily goal in minutes"/> minutes
            </span>
          </label>
          <button className={s.save} disabled={!!busy} type="submit">
            <Check size={17}/>{busy === "save" ? "Saving..." : "Save changes"}
          </button>
        </form> : <p role="alert">Preferences unavailable. <button onClick={() => location.reload()}>Reload</button></p>}
        <p>{profile ? "Your photo and name are private. Clubs and the leaderboard use your chosen aliases." :
          "Guest preferences and activity stay in this browser."}</p>
      </section>
      {profile ? <section id="sync">
        <h2>Library sync</h2>
        <div className={s.status}>{profile.positions ? <Cloud size={19}/> : <CloudOff size={19}/>}
          {profile.positions ? "Progress and bookmark sync is on" : "Progress sync unavailable"}</div>
        {profile.pdfs ? <>
          <label className={s.toggle}>
            <input type="checkbox" checked={!!enabled} disabled={enabled === null || !!busy} onChange={event => {
              try { change(event.target.checked); }
              catch { showToast({tone:"error", message:"Could not update this browser's sync preference."}); }
            }}/>
            Sync new PDFs and EPUBs across devices
          </label>
          <p>{enabled === null ? "Browser preference unavailable." : enabled ?
            "New books added here upload to your private library." :
            "New files stay in this browser. Existing cloud books are unchanged."}</p>
          {files.length ? files.map(book =>
            <button key={book.id} disabled={!!busy} onClick={() => run("file:"+book.id, () => copyGuest(book))}>
              <Import size={17}/>{busy === "file:"+book.id ? "Syncing..." : "Sync: " + book.title}
            </button>) :
            <button disabled={!!busy} onClick={() => run("files", showFiles)}>
              <Import size={17}/>{busy === "files" ? "Checking..." : "Import guest PDFs and EPUBs"}
            </button>}
        </> : <p role="alert">File sync unavailable. New files stay in this browser.</p>}
        {!!imports.length && <button disabled={!!busy} onClick={() => run("import", importProgress)}>
          <Import size={17}/>{busy === "import" ? "Importing..." :
            "Import guest progress for "+imports.length+(imports.length === 1 ? " title" : " titles")}
        </button>}
        <div className={s.exit}>
          <button disabled={!!busy} onClick={() => run("signout", async () => {
            await signOutReader();
            window.location.replace("/library");
          })}><LogOut size={17}/>{busy === "signout" ? "Signing out..." : "Sign out"}</button>
        </div>
      </section> : <section>
        <h2>Library sync</h2>
        <p>Sign in for your purchases and synced books. Guest books stay here until you choose to import them.</p>
        <Link href="/library" prefetch={false}>My library <ArrowRight size={16}/></Link>
      </section>}
    </div>
  </div>;
}

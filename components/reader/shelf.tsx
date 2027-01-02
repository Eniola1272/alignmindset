"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, Bookmark, Cloud, CloudUpload, Flag, Headphones, LayoutGrid, List, Plus, Search, Trash2, Users, X } from "lucide-react";
import { first, type Book, type RecordState } from "@/lib/reader/model";
import { clearPosition, importableProgress, resume } from "@/lib/reader/sync";
import { mergeShelf, pdfUrl, personalFormat } from "@/lib/reader/personal";
import type { ReaderProfile } from "@/lib/reader/positions";
import { ReaderHeader } from "./reader-header";
import { useAutoSync } from "./use-auto-sync";
import { audiobook, audiobooks } from "@/lib/reader/audio";
import { useCurrentAudio } from "./audio-session";
import { useToast } from "@/components/toast-provider";
import s from "./reader.module.css";

function Cover({ book }: { book: Book }) {
  const i = book.artwork ?? 0;
  if (book.cover) return <span className={s.cover}><img src={book.cover} loading="lazy" alt="" /></span>;
  return (
    <span className={s.cover} aria-hidden style={{
      backgroundPosition: `${(i % 3) * 50}% ${i < 3 ? 0 : 100}%`,
      color: ["#fff7db", "#221a14", "#15337b", "#241d45", "#fff1c3", "#173c30"][i]
    }}>
      <b>{book.title}</b><small>Align Mindset</small>
    </span>
  );
}

const filters = ["All", "Reading", "Audiobooks", "Finished", "Bookmarked"] as const;

export function Shelf({books, invalid, profile, login}: {
  books: Book[]; invalid: boolean; profile: ReaderProfile | null; login?: string
}) {
  const router = useRouter();
  const current = useCurrentAudio();
  const [items, setItems] = useState(() => mergeShelf([], profile?.pdfs ?? [], books));
  const [records, setRecords] = useState<Record<string, RecordState>>({});
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState("");
  const [offerImport, setOfferImport] = useState(false);
  const {enabled:autoSync} = useAutoSync(profile?.id);
  const file = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (profile && login && new URLSearchParams(location.search).has("login")) {
      window.history.replaceState(window.history.state, "", "/library");
      showToast(login === "success" ? {message:"Signed in to Align Reader.", tone:"success"} :
        {message:"Sign-in failed. Your previous account is still active.", tone:"error"});
      if (login === "success") {
        if (importableProgress([...books,...audiobooks].map(book => book.id), profile).length) {
          setOfferImport(true);
        } else if (profile.pdfs) {
          void import("@/lib/reader/pdf").then(module => module.localBooks())
            .then(files => setOfferImport(files.some(file => !profile.pdfs?.some(b => b.id === file.id))))
            .catch(() => {});
        }
      }
    }
  }, [books, profile, login, showToast]);

  useEffect(() => {
    let live = true;
    async function refresh() {
      const audio = audiobooks.filter(b => resume(b.id,profile).onShelf);
      const base = [...audio,...books];
      const records = Object.fromEntries([...base,...(profile?.pdfs ?? [])].map(book => [book.id,resume(book.id,profile)]));
      setItems(mergeShelf([], profile?.pdfs ?? [],base));
      setRecords(records);
      const { localBooks } = await import("@/lib/reader/pdf");
      const local = await localBooks(profile?.id).catch(() => []);
      if (!live) return;
      setItems(mergeShelf(local, profile?.pdfs ?? [],base));
      setRecords({...Object.fromEntries(local.map(book => [book.id,resume(book.id,profile)])),...records});
      try { setList(localStorage.getItem("reader:view") === "list"); } catch {}
    }
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => { live = false; window.removeEventListener("pageshow", refresh); };
  }, [books, profile]);

  useEffect(() => {
    if (!current || current.user !== profile?.id) return;
    const book = audiobook(current.id);
    if (!book) return;
    setRecords(old => ({...old,[book.id]:current.state}));
    setItems(old => {
      if (!current.state.onShelf) return old.filter(b => b.id !== book.id);
      return old.some(b => b.id === book.id) ? old : [book,...old];
    });
  }, [current,profile]);

  useEffect(() => {
    if (!profile) return;
    const refresh = () => {
      if (!document.hidden && !busy && !syncing) router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [profile, router, busy, syncing]);

  async function syncBook(book: Book) {
    if (!profile) return;
    setSyncing(book.id);
    try {
      const {uploadBook} = await import("@/lib/reader/pdf");
      await uploadBook(book, profile.id);
      router.refresh();
      showToast({title:"Book synced", message:book.title, tone:"success"});
    } catch (error) {
      showToast({title:"Saved on this device", message:error instanceof Error ? error.message : "Retry sync from your shelf.", tone:"error"});
    } finally { setSyncing(""); }
  }

  async function add(input: File) {
    setBusy(true);
    try {
      const { importBook } = await import("@/lib/reader/pdf");
      const book = await importBook(input, profile?.id);
      if (profile?.pdfs?.some(b => b.id === book.id)) {
        showToast({message:"This book is already in your cloud library.", tone:"info"});
        return;
      }
      setItems(current => [book, ...current.filter(b => b.id !== book.id)]);
      setFilter("All");
      setQuery("");
      if (profile && autoSync && profile.pdfs) await syncBook(book);
      else showToast({title: "Added to this device", message: book.title, tone: "success"});
    } catch (e) {
      showToast({title: "Could not add book", message: e instanceof Error ? e.message : "Check your browser storage.", tone: "error"});
    } finally { setBusy(false); }
  }

  async function remove(book: Book) {
    const cloud = book.kind === "cloud";
    const warning = cloud
      ? `Delete "${book.title}", its bookmarks and progress from your cloud library and this device? Separate local copies on other devices will remain.`
      : `Remove "${book.title}" and its reading progress from this device?`;
    if (!confirm(warning)) return;
    setBusy(true);
    try {
      if (cloud && profile) {
        const response = await fetch(pdfUrl(book.id, profile.id), {
          method:"DELETE", headers:{"Content-Type":"application/json"}
        });
        if (!response.ok) throw new Error();
        const {localBooks, removeLocal} = await import("@/lib/reader/pdf");
        for (const local of await localBooks(profile.id)) {
          if (local.id === book.id || local.syncedId === book.id) {
            await removeLocal(local.id, profile.id);
            clearPosition(local.id, profile.id);
          }
        }
        router.refresh();
      } else if (book.kind === "purchase") {
        const response = await fetch("/library/file", { method: "DELETE" });
        if (!response.ok) throw new Error();
      } else {
        const {removeLocal} = await import("@/lib/reader/pdf");
        await removeLocal(book.id, profile?.id);
      }
      if (!profile || book.kind !== "purchase") clearPosition(book.id, profile?.id);
      setItems(current => current.filter(b => b.id !== book.id));
      showToast({message:"Book removed.", tone:"success"});
      if (book.kind === "purchase") window.location.replace("/library");
    } catch {
      showToast({title: "Could not remove book", message: "Please try again.", tone: "error"});
    } finally { setBusy(false); }
  }

  const state = (book: Book) => current?.id === book.id && current.user === profile?.id ? current.state : records[book.id] ?? first;
  const recent = items.filter(b => state(b).updated && state(b).percent < 100)
    .sort((a,b) => state(b).updated - state(a).updated)[0];
  const pick = recent ?? items.find(b => b.kind === "purchase") ?? items.find(b => b.artwork === 1)!;
  const visible = items.filter(b => {
    const record = state(b);
    if (filter === "Audiobooks" && b.kind !== "audio") return false;
    if (filter === "Reading" && (!record.updated || record.percent === 100)) return false;
    if (filter === "Finished" && record.percent < 100) return false;
    if (filter === "Bookmarked" && !record.marks.length) return false;
    return (b.title + " " + b.author).toLowerCase().includes(query.toLowerCase().trim());
  });

  return <div className={s.shelf}>
    <ReaderHeader identity={profile?.identity} login={login}>
        <input hidden type="file" accept=".pdf,application/pdf,.epub,application/epub+zip" ref={file} onChange={e => {
          const input = e.target.files?.[0];
          if (input) void add(input);
          e.target.value = "";
        }}/>
        <button className={s.add} disabled={busy || !!syncing} title={profile?.pdfs && autoSync ? "Add a PDF or EPUB to your private cloud library" : "Add a PDF or EPUB to this device"} onClick={() => file.current?.click()}>
          {profile?.pdfs && autoSync ? <CloudUpload size={18}/> : <Plus size={18}/>}{syncing ? "Syncing..." : "Add book"}
        </button>
    </ReaderHeader>
    <div className={s.wrap}>
      {offerImport && <div className={s.importNotice}>
        <span>Your guest library is still on this device.</span>
        <Link href="/library/profile#sync" prefetch={false}>Review imports <ArrowUpRight size={15}/></Link>
        <button title="Dismiss" aria-label="Dismiss" onClick={() => setOfferImport(false)}><X size={17}/></button>
      </div>}
      {invalid && <p role="alert">This order link is invalid. Open the link from your purchase email or contact Align Mindset.</p>}
      {profile && !profile.positions && <p role="alert">Cloud sync is unavailable. Your progress will stay on this device until you reconnect.</p>}
      {profile?.pdfs === null && <p role="alert">Your cloud books are unavailable. New books will stay on this device until you retry.</p>}
      <section className={s.feature}>
        <div className={s.kicker}><Bookmark size={16} fill="currentColor"/>{pick.kind === "audio" ? "Continue listening" : recent ? "Continue reading" : pick.kind === "purchase" ? "Your book" : "Editor's pick"}</div>
        <h1>{pick.title}</h1>
        <p>{pick.author}{recent ? " · " + state(pick).percent + (pick.kind === "audio" ? "% played" : "% read") : pick.kind === "essay" ? " · Short read" : ""}</p>
        <div className={s.actions}>
          {pick.kind === "audio" ? <Link href={"/library/" + pick.id}><Headphones size={18}/>Resume</Link> : <>
            <Link href={"/library/" + pick.id}><BookOpen size={17}/>{recent ? "Resume" : "Start reading"}</Link>
            <Link href={"/library/" + pick.id + "?listen=1"}><Headphones size={18}/>Listen</Link>
          </>}
        </div>
      </section>

      <section aria-label="Bookshelf">
        <div className={s.shortcuts}>
          <Link href="/library/discover" className={s.discover}><Headphones size={17}/>Discover {audiobooks.length} free audiobooks <ArrowUpRight size={16}/></Link>
          <Link href="/library/challenges" className={s.discover} prefetch={false}><Flag size={17}/>Weekly challenges <ArrowUpRight size={16}/></Link>
          <Link href="/library/clubs" className={s.discover} prefetch={false}><Users size={17}/>Friends &amp; clubs <ArrowUpRight size={16}/></Link>
        </div>
        <div className={s.heading}>
          <h2>My bookshelf</h2>
          <label className={s.search}><Search size={17}/>
            <input value={query} placeholder="Search title or author" aria-label="Search title or author" onChange={e => setQuery(e.target.value)}/>
            {query && <button aria-label="Clear search" onClick={() => setQuery("")}><X size={16}/></button>}
          </label>
          <div className={s.views}>
            {[LayoutGrid, List].map((Icon, i) => <button key={i} aria-pressed={list === !!i}
              title={i ? "List view" : "Grid view"} onClick={() => {
                setList(!!i);
                try {localStorage.setItem("reader:view", i ? "list" : "grid");} catch {}
              }}><Icon size={18}/></button>)}
          </div>
        </div>
        <div className={s.filters}>
          {filters.map(tab => <button key={tab} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>
            {tab}{tab === "All" ? " (" + items.length + ")" : ""}
          </button>)}
        </div>
        <div className={list ? s.list : s.grid}>
          {visible.map(book => <article key={book.id} className={s.item} data-kind={book.kind}>
            <Link href={"/library/" + book.id} prefetch={false}>
              <Cover book={book}/>
              <div className={s.description}>
                <h3>{book.title}</h3>
                <p>{book.kind === "audio" && <Headphones size={14}/>} {book.author}
                  {(book.kind==="cloud" || book.kind==="local") && " · "+personalFormat(book.id).toUpperCase()}</p>
                <div className={s.meter}><progress max="100" value={state(book).percent}/>{state(book).percent}%</div>
              </div>
            </Link>
            {profile && book.kind === "local" &&
              <button className={s.upload} disabled={!!syncing || busy} onClick={() => syncBook(book)}>
                <CloudUpload size={16}/>{syncing === book.id ? "Syncing..." : "Sync "+personalFormat(book.id).toUpperCase()}
              </button>}
            {book.kind === "cloud" && <span className={s.synced} title="Synced across devices"><Cloud size={16}/>Synced</span>}
            {(book.kind === "local" || book.kind === "cloud" || (book.kind === "purchase" && !profile?.ownsPurchase)) &&
              <button className={s.remove} disabled={busy || !!syncing} title={book.kind === "cloud" ? "Delete from cloud library" : "Remove from this device"} onClick={() => remove(book)}><Trash2 size={16}/></button>}
          </article>)}
        </div>
        {!visible.length && <div className={s.empty}>
          <p>{query ? "No titles match your search." : filter === "Bookmarked" ? "No bookmarks yet." : "No books here yet."}</p>
          {filter === "Audiobooks" && !query ? <Link href="/library/discover">Browse audiobooks</Link> :
            <button onClick={() => {setFilter("All");setQuery("");}}>Show all books</button>}
        </div>}
      </section>
      <footer className={s.foot}>{profile?.pdfs && autoSync ? "Private PDF & EPUB sync on · 50 MB per file · 500 MB per account" : "New PDFs and EPUBs are saved in this browser only."}
        <Link href="/library/leaderboard" prefetch={false}>Weekly leaderboard</Link>
        <Link href="/books">Bookstore <ArrowUpRight size={14}/></Link>
        <Link href="/">Align Mindset <ArrowUpRight size={14}/></Link>
      </footer>
    </div>
  </div>;
}

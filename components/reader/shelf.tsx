"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, BookOpenText, Bookmark, ChartNoAxesColumn, Headphones, LayoutGrid, List, Plus, Search, Trash2, X } from "lucide-react";
import { first, type Book, type RecordState } from "@/lib/reader/model";
import { localId, resume } from "@/lib/reader/sync";
import type { ReaderProfile } from "@/lib/reader/positions";
import { Account } from "./account";
import { useToast } from "@/components/toast-provider";
import s from "./reader.module.css";

function Cover({ book }: { book: Book }) {
  const i = book.artwork ?? 0;
  if (book.cover) return <span className={s.cover}><img src={book.cover} alt="" /></span>;
  return (
    <span className={s.cover} aria-hidden style={{
      backgroundPosition: `${(i % 3) * 50}% ${i < 3 ? 0 : 100}%`,
      color: ["#fff7db", "#221a14", "#15337b", "#241d45", "#fff1c3", "#173c30"][i]
    }}>
      <b>{book.title}</b><small>Align Mindset</small>
    </span>
  );
}

const filters = ["All", "Reading", "Finished", "Bookmarked"] as const;

export function Shelf({books, invalid, profile, login}: {
  books: Book[]; invalid: boolean; profile: ReaderProfile | null; login?: string
}) {
  const [items, setItems] = useState(books);
  const [records, setRecords] = useState<Record<string, RecordState>>({});
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    let live = true;
    async function refresh() {
      const { localBooks } = await import("@/lib/reader/pdf");
      const local = await localBooks(profile?.id).catch(() => []);
      if (!live) return;
      const all = [...local, ...books];
      setItems(all);
      setRecords(Object.fromEntries(all.map(book => [book.id, resume(book.id, profile)])));
      try { setList(localStorage.getItem("reader:view") === "list"); } catch {}
    }
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => { live = false; window.removeEventListener("pageshow", refresh); };
  }, [books, profile]);

  async function add(input: File) {
    setBusy(true);
    try {
      const { importPdf } = await import("@/lib/reader/pdf");
      const book = await importPdf(input, profile?.id);
      setItems(current => [book, ...current.filter(b => b.id !== book.id)]);
      setFilter("All");
      setQuery("");
      showToast({title: "Added to this device", message: book.title, tone: "success"});
    } catch (e) {
      showToast({title: "Could not add book", message: e instanceof Error ? e.message : "Check your browser storage.", tone: "error"});
    } finally { setBusy(false); }
  }

  async function remove(book: Book) {
    if (!confirm(`Remove "${book.title}" and its reading progress from this device?`)) return;
    try {
      if (book.kind === "purchase") {
        const response = await fetch("/library/file", { method: "DELETE" });
        if (!response.ok) throw new Error();
      } else {
        const {removeLocal} = await import("@/lib/reader/pdf");
        await removeLocal(book.id, profile?.id);
      }
      if (!profile || book.kind === "local") localStorage.removeItem("reader:v1:" + localId(book.id, profile?.id));
      setItems(current => current.filter(b => b.id !== book.id));
      if (book.kind === "purchase") window.location.replace("/library");
    } catch {
      showToast({title: "Could not remove book", message: "Please try again.", tone: "error"});
    }
  }

  const state = (book: Book) => records[book.id] ?? first;
  const recent = items.filter(b => state(b).updated && state(b).percent < 100)
    .sort((a,b) => state(b).updated - state(a).updated)[0];
  const pick = recent ?? items.find(b => b.kind === "purchase") ?? items.find(b => b.artwork === 1)!;
  const visible = items.filter(b => {
    const record = state(b);
    if (filter === "Reading" && (!record.updated || record.percent === 100)) return false;
    if (filter === "Finished" && record.percent < 100) return false;
    if (filter === "Bookmarked" && !record.marks.length) return false;
    return (b.title + " " + b.author).toLowerCase().includes(query.toLowerCase().trim());
  });

  return <div className={s.shelf}>
    <header className={s.nav}>
      <div className={s.wrap}>
        <Link href="/" className={s.logo}><BookOpenText size={29}/>Align Reader</Link>
        <nav>
          <Link href="/library" aria-current="page">My library</Link>
          <Link href="/library/activity" prefetch={false}>Activity</Link>
          <Link href="/books">Bookstore <ArrowUpRight size={15}/></Link>
        </nav>
        <input hidden type="file" accept=".pdf,application/pdf" ref={file} onChange={e => {
          const input = e.target.files?.[0];
          if (input) void add(input);
          e.target.value = "";
        }}/>
        <div className={s.tools}>
          <Link className={s.mobileActivity} href="/library/activity" title="Reading activity"
            aria-label="Reading activity" prefetch={false}><ChartNoAxesColumn size={19}/></Link>
          <button className={s.add} disabled={busy} onClick={() => file.current?.click()}>
            <Plus size={18}/>{busy ? "Adding..." : "Add PDF"}
          </button>
          <Account profile={profile} login={login} books={books}/>
        </div>
      </div>
    </header>
    <div className={s.wrap}>
      {invalid && <p role="alert">This order link is invalid. Open the link from your purchase email or contact Align Mindset.</p>}
      {profile && !profile.positions && <p role="alert">Cloud sync is unavailable. Your progress will stay on this device until you reconnect.</p>}
      <section className={s.feature}>
        <div className={s.kicker}><Bookmark size={16} fill="currentColor"/>{recent ? "Continue reading" : pick.kind === "purchase" ? "Your book" : "Editor's pick"}</div>
        <h1>{pick.title}</h1>
        <p>{pick.author}{recent ? " · " + state(pick).percent + "% read" : pick.kind === "essay" ? " · Short read" : ""}</p>
        <div className={s.actions}>
          <Link href={"/library/" + pick.id}><BookOpen size={17}/>{recent ? "Resume" : "Start reading"}</Link>
          <Link href={"/library/" + pick.id + "?listen=1"}><Headphones size={18}/>Listen</Link>
        </div>
      </section>

      <section aria-label="Bookshelf">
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
          {visible.map(book => <article key={book.id} className={s.item}>
            <Link href={"/library/" + book.id} prefetch={false}>
              <Cover book={book}/>
              <div className={s.description}>
                <h3>{book.title}</h3>
                <p>{book.author}</p>
                <div className={s.meter}><progress max="100" value={state(book).percent}/>{state(book).percent}%</div>
              </div>
            </Link>
            {(book.kind === "local" || (book.kind === "purchase" && !profile?.ownsPurchase)) &&
              <button className={s.remove} title="Remove from this device" onClick={() => remove(book)}><Trash2 size={16}/></button>}
          </article>)}
        </div>
        {!visible.length && <div className={s.empty}>
          <p>{query ? "No titles match your search." : filter === "Bookmarked" ? "No bookmarks yet." : "No books here yet."}</p>
          <button onClick={() => {setFilter("All");setQuery("");}}>Show all books</button>
        </div>}
      </section>
      <footer className={s.foot}>{profile ? "Personal PDFs stay in this browser." : "Personal PDFs and reading progress are saved in this browser."}
        <Link href="/books">Bookstore <ArrowUpRight size={14}/></Link>
        <Link href="/">Align Mindset <ArrowUpRight size={14}/></Link>
      </footer>
    </div>
  </div>;
}

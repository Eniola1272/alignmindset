"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ArrowLeft, Bookmark, BookMarked, ChevronLeft, ChevronRight, Check, FileText,
  Minus, Pause, Play, Plus, Settings2, SkipBack, SkipForward, X
} from "lucide-react";
import { first, progress, readingVoice, samePlace, sentences, type Book, type Place } from "@/lib/reader/model";
import { localId, positionWriter, resume, type SyncState } from "@/lib/reader/sync";
import type { ReaderProfile } from "@/lib/reader/positions";
import { useActivity } from "./use-activity";
import s from "./reader.module.css";

type Preferences = {theme: "Paper" | "Light" | "Night"; size: number; rate: number; voice: string};
const defaults: Preferences = { theme: "Paper", size: 21, rate: 1, voice: "" };

export function Reader({id, initial, profile}: {id: string; initial?: Book; profile: ReaderProfile | null}) {
  const writer = useRef<ReturnType<typeof positionWriter> | null>(null);
  const [sync, setSync] = useState<SyncState>("saved");
  const last = useRef(first);
  const prefsKey = localId("reader:prefs", profile?.id);
  const [book, setBook] = useState(initial);
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [record, setRecord] = useState(first);
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState(defaults);
  const [panel, setPanel] = useState<"settings" | "marks" | null>(null);
  const [original, setOriginal] = useState(false);
  const [groups, setGroups] = useState<string[][]>([]);
  const [loadedPage, setLoadedPage] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voice = readingVoice(voices, prefs.voice);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const manualScroll = useRef(false);
  const {page, sentence, marks} = record;
  const loaded = ready && loadedPage === page;
  const text = loaded ? groups.flat() : [];
  const current = text[sentence] || "";
  const pages = book?.pages || 1;
  const showOriginal = !!doc && loaded && (original || !text.length);
  const marked = marks.some(mark => samePlace(mark, record));
  const position = record.percent === 100 ? 100 : progress(record, pages, text.length);
  const {speaking, failed: activityFailed} = useActivity({
    book: id, user: profile?.id, cloud: !!profile && !!initial, page, playing, finished: position === 100,
    blocked: !loaded || !!error || !!panel || sync === "conflict"
  });

  useEffect(() => {
    let live = true;
    let pdf: PDFDocumentProxy | undefined;
    last.current = resume(id, profile);
    setRecord(last.current);
    try {
      setPrefs({...defaults, ...JSON.parse(localStorage.getItem(prefsKey) || "{}")});
    } catch {}
    const speech = window.speechSynthesis;
    const update = () => setVoices(speech.getVoices());
    if (speech && window.SpeechSynthesisUtterance) {
      setSupported(true);
      update();
      speech.addEventListener("voiceschanged", update);
      if (new URLSearchParams(location.search).has("listen")) {
        setPlaying(true);
        window.history.replaceState(window.history.state, "", location.pathname);
      }
    }
    if (initial?.kind === "essay") {
      setReady(true);
    } else if (id === "ask-for-help" && !initial) {
      setError("Open the Align Reader link in your purchase email to read this book on this device.");
    } else {
      import("@/lib/reader/pdf").then(m => m.loadPdf(id, initial, profile?.id)).then(result => {
        if (!live) { void result.doc.destroy(); return; }
        pdf = result.doc;
        setDoc(pdf);
        setBook(result.book);
        setRecord(prev => ({...prev, page: Math.min(prev.page, result.book.pages - 1)}));
        setReady(true);
      }).catch(e => { if (live) setError(e.message); });
    }
    return () => {
      live = false;
      speech?.removeEventListener("voiceschanged", update);
      void pdf?.destroy();
    };
  }, [id, initial, profile, prefsKey]);

  useEffect(() => {
    if (!ready || !book) return;
    let live = true;
    async function extract() {
      let paragraphs = book?.paragraphs ?? [];
      if (doc) {
        const source = await doc.getPage(page + 1);
        const content = await source.getTextContent();
        const lines = content.items.flatMap(item => "str" in item ? [item.str + (item.hasEOL ? "\n" : "")] : []).join(" ");
        paragraphs = lines.replace(/-\s*\n\s*(?=[a-z])/g, "")
          .split(/(?<=[.!?])\s*\n/).map(line => line.replace(/\s+/g, " ").trim());
      }
      if (!live) return;
      const result = paragraphs.map(sentences).filter(group => group.length);
      const count = result.flat().length;
      setGroups(result);
      setRecord(prev => ({...prev, sentence: Math.min(prev.sentence, Math.max(0, count - 1))}));
      if (!count) setPlaying(false);
      setLoadedPage(page);
    }
    extract().catch(() => { if (live) setError("This page could not be read. Try opening the PDF again."); });
    return () => { live = false; };
  }, [ready, book, doc, page]);

  useEffect(() => {
    if (!profile || !initial) return;
    let live = true;
    const queue = positionWriter(id, profile, state => {
      if (!live) return;
      setSync(state);
      if (state === "conflict") setPlaying(false);
    });
    writer.current = queue;
    queue.start();
    window.addEventListener("online", queue.flush);
    window.addEventListener("pagehide", queue.flush);
    return () => {
      live = false;
      window.removeEventListener("online", queue.flush);
      window.removeEventListener("pagehide", queue.flush);
      void queue.flush();
      writer.current = null;
    };
  }, [id, profile, initial]);

  useEffect(() => {
    if (!loaded || !book) return;
    const previous = last.current;
    const changed = !previous.updated || !samePlace(record, previous) ||
      previous.percent !== position || previous.marks !== record.marks;
    const saved = {...record, percent: position, updated: changed ? Date.now() : previous.updated};
    last.current = saved;
    try {
      localStorage.setItem("reader:v1:" + localId(id, profile?.id), JSON.stringify(saved));
      if (changed) writer.current?.save(saved);
    } catch { setStorageError(true); }
  }, [id, loaded, book, position, record, profile]);

  useEffect(() => {
    if (ready) {
      try {localStorage.setItem(prefsKey, JSON.stringify(prefs));} catch {}
    }
  }, [ready, prefs, prefsKey]);

  useEffect(() => {
    if (!showOriginal || !doc) return;
    let live = true;
    import("@/lib/reader/pdf").then(m => m.renderPage(doc, page, 1480)).then(canvas => {
      if (live) paper.current?.replaceChildren(canvas);
    }).catch(() => {if (live) setError("Unable to display this PDF page.");});
    return () => { live = false; };
  }, [showOriginal, doc, page]);

  useEffect(() => {
    if (!loaded || !view.current) return;
    const area = view.current;
    const target = area.querySelector<HTMLElement>("[data-active=true]");
    if (manualScroll.current) return;
    if ((!sentence && !playing) || showOriginal) area.scrollTop = 0;
    else if (target) {
      const top = target.getBoundingClientRect().top - area.getBoundingClientRect().top;
      if (!playing || top < 0 || top > area.clientHeight * .72) {
        area.scrollTop += top - area.clientHeight * .25;
      }
    }
  }, [sentence, page, loaded, playing, showOriginal, prefs.size]);

  useEffect(() => {
    const area = view.current;
    if (!area || !loaded || playing || showOriginal) return;
    let timer: ReturnType<typeof setTimeout>;
    function track() {
      if (!area || !manualScroll.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!manualScroll.current) return;
        const line = area.getBoundingClientRect().top + area.clientHeight * .24;
        const spans = Array.from(area.querySelectorAll("[data-active]"));
        const n = spans.findIndex(span => span.getBoundingClientRect().bottom > line);
        const next = area.scrollTop < 8 ? 0 : n;
        if (next >= 0) setRecord(r => r.percent === 100 || r.sentence === next ? r : {...r, sentence: next});
      }, 120);
    }
    area.addEventListener("scroll", track);
    return () => {
      area.removeEventListener("scroll", track);
      clearTimeout(timer);
      manualScroll.current = false;
    };
  }, [loaded, playing, showOriginal, page]);

  useEffect(() => {
    if (!playing || !current || !supported || !loaded) return;
    const speech = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(current);
    utterance.rate = prefs.rate;
    utterance.voice = voice;
    utterance.lang = utterance.voice?.lang || "en";
    let live = true;
    utterance.onstart = () => { if (live) speaking.current = true; };
    utterance.onend = () => {
      if (!live) return;
      speaking.current = false;
      if (sentence + 1 < text.length) {
        setRecord(r => ({...r, sentence: sentence + 1, percent: 0}));
      } else if (page + 1 < pages) {
        setRecord(r => ({...r, page: page + 1, sentence: 0, percent: 0}));
      } else {
        setRecord(r => ({...r, percent: 100}));
        setPlaying(false);
      }
    };
    utterance.onerror = () => {
      if (!live) return;
      speaking.current = false;
      setPlaying(false);
      setNotice("Speech stopped. Tap play or try another voice in settings.");
    };
    speech.speak(utterance);
    return () => { live = false; speaking.current = false; speech.cancel(); };
  }, [playing, current, prefs.rate, voice, page, sentence, pages, text.length, supported, loaded, speaking]);

  function go(to: Place) {
    manualScroll.current = false;
    setNotice("");
    setRecord(r => ({...r, page: to.page, sentence: to.sentence, percent: 0}));
  }

  function togglePlay() {
    setNotice("");
    if (!playing) {
      setOriginal(false);
      if (record.percent === 100) go({page: 0, sentence: 0});
    }
    setPlaying(!playing);
  }

  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);

  let index = 0;
  return <div className={s.reader} data-theme={prefs.theme}>
    <header className={s.readerBar}>
      <Link href="/library" prefetch={false} aria-label="Library"><ArrowLeft size={19}/><span>Library</span></Link>
      <strong>{book?.title ?? "Align Reader"}</strong>
      <div>
        {doc && text.length > 0 && <button title={original ? "Show reading text" : "Original PDF"} aria-pressed={original} onClick={() => {setPlaying(false);setOriginal(!original);}}><FileText/></button>}
        <button title={marked ? "Remove bookmark" : "Bookmark position"} disabled={!loaded} aria-pressed={marked} onClick={() =>
          setRecord({...record, marks: marked ? marks.filter(m => !samePlace(m, record)) : [...marks, {page, sentence}]})
        }><Bookmark fill={marked ? "currentColor" : "none"}/></button>
        <button title="Bookmarks" onClick={() => setPanel("marks")}><BookMarked/></button>
        <button title="Reading settings" onClick={() => setPanel("settings")}><Settings2/></button>
      </div>
    </header>
    <div className={s.viewport} data-reading-area ref={view} tabIndex={0}
      onWheel={() => { manualScroll.current = !playing; }}
      onTouchMove={() => { manualScroll.current = !playing; }}
      onKeyDown={e => {
        if (["PageDown","PageUp","ArrowDown","ArrowUp","Home","End"," "].includes(e.key)) manualScroll.current = !playing;
      }}>
      <article className={s.paper} style={{fontSize: prefs.size}}>
        {error ? <p role="alert">{error}</p> : !loaded ? <p role="status">Opening book...</p> :
        showOriginal ? <>
          {!text.length && <small>No readable text on this page. Audio is unavailable here.</small>}
          <div ref={paper} role="img" aria-label={"PDF page " + (page + 1)} />
        </> : <>
          {page === 0 && <><small>{book?.author}</small><h1>{book?.title}</h1></>}
          {groups.map((group, i) => <p key={i}>{group.map(part => {
            const n = index++;
            return <span key={n} data-active={n === sentence} onClick={() => {
              if (!window.getSelection()?.toString()) go({page, sentence:n});
            }}>{part} </span>;
          })}</p>)}
        </>}
        {loaded && !error && page === pages - 1 && (record.percent === 100 ?
          <Link href="/library" className={s.finish}><Check size={17}/>Finished · Back to shelf</Link> :
          <button className={s.finish} onClick={() => {setPlaying(false);setRecord({...record, percent: 100});}}><Check size={17}/>Mark as finished</button>)}
      </article>
    </div>
    {loaded && !error && <footer className={s.controls}>
      {activityFailed && <small role="status">Readerboard could not save activity. Retrying...</small>}
      {sync === "conflict" && <div className={s.sync} role="alert">
        Progress and bookmarks differ. Keep:
        <button onClick={() => writer.current?.chooseLocal()}>This device ({position}%)</button>
        <button onClick={() => writer.current?.chooseRemote()}>Cloud ({writer.current?.remote()?.position.percent}%)</button>
      </div>}
      {sync === "offline" && !storageError && <div className={s.sync} role="status">
        Saved on this device only.
        <button onClick={() => window.location.reload()}>Retry sync</button>
      </div>}
      {(notice || storageError || !supported) && <small role="status">{notice || (storageError ? "Progress could not be saved." : "Speech is not supported in this browser.")}</small>}
      <div className={s.seek} data-reading-area>
        <span>{pages > 1 ? `Page ${page+1} / ${pages}` : text.length ? `Sentence ${sentence+1} / ${text.length}` : "Page 1"}</span>
        <input type="range" aria-label={pages > 1 ? "Page" : "Sentence"} min={1} max={pages > 1 ? pages : Math.max(1,text.length)}
          value={(pages > 1 ? page : sentence)+1} onChange={e => go(pages > 1 ? {page:+e.target.value - 1, sentence:0} : {page:0, sentence:+e.target.value - 1})}/>
        <span>{position}%</span>
      </div>
      <div className={s.player} data-reading-area>
        {pages > 1 && <button disabled={!page} title="Previous page" onClick={() => go({page:page-1,sentence:0})}><ChevronLeft/></button>}
        <button disabled={!sentence} title="Previous sentence" onClick={() => go({page,sentence:sentence-1})}><SkipBack/></button>
        <button className={s.play} disabled={!current || !supported} title={playing ? "Pause" : "Read aloud"} onClick={togglePlay}>
          {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
        </button>
        <button disabled={sentence+1 >= text.length} title="Next sentence" onClick={() => go({page,sentence:sentence+1})}><SkipForward/></button>
        <select title="Narration speed" aria-label="Narration speed" value={prefs.rate} onChange={e => setPrefs({...prefs,rate:+e.target.value})}>
          {[.75,1,1.25,1.5,1.75,2].map(n => <option key={n} value={n}>{n}x</option>)}
        </select>
        {pages > 1 && <button disabled={page+1 >= pages} title="Next page" onClick={() => go({page:page+1,sentence:0})}><ChevronRight/></button>}
      </div>
    </footer>}
    <dialog className={s.panel} aria-label={panel === "marks" ? "Bookmarks" : "Reading settings"} ref={dialog} onClose={() => setPanel(null)} onClick={e => {
      if (e.target === dialog.current) setPanel(null);
    }}>
      <div>
        <header>{panel === "marks" ? "Bookmarks" : "Reading settings"}<button title="Close" onClick={() => setPanel(null)}><X/></button></header>
        {panel === "marks" ? <>
          {!marks.length && <p>No bookmarks in this book yet.</p>}
          {marks.map(mark => <button className={s.mark} key={mark.page+":"+mark.sentence} onClick={() => {go(mark);setOriginal(false);setPanel(null);}}>
            <Bookmark size={16}/> Page {mark.page+1} · Sentence {mark.sentence+1}
          </button>)}
        </> : <>
          <div className={s.options}>{(["Paper","Light","Night"] as const).map(theme =>
            <button key={theme} aria-pressed={theme === prefs.theme} onClick={() => setPrefs({...prefs,theme})}>{theme}</button>
          )}</div>
          <div className={s.options}>
            <button title="Smaller text" disabled={prefs.size <= 15} onClick={() => setPrefs({...prefs,size:prefs.size-2})}><Minus/></button>
            Text · {prefs.size}px
            <button title="Larger text" disabled={prefs.size >= 33} onClick={() => setPrefs({...prefs,size:prefs.size+2})}><Plus/></button>
          </div>
          <label>Reading voice<select value={voice?.voiceURI ?? "system"} onChange={e => setPrefs({...prefs,voice:e.target.value})}>
            <option value="system">Browser default (English)</option>
            {voices.map((v,i) => <option key={i} value={v.voiceURI}>{v.name} ({v.lang}){v.localService ? "" : " · Online"}</option>)}
          </select></label>
        </>}
      </div>
    </dialog>
  </div>;
}

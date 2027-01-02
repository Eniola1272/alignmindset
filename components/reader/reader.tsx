"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Epub, Chapter } from "@/lib/reader/epub";
import {
  ChevronDown, Bookmark, BookMarked, ChevronLeft, ChevronRight, Check, FileText, BookOpen, Rows3,
  ListTree, Minus, Pause, Play, Plus, Settings2, SkipBack, SkipForward, X
} from "lucide-react";
import { first, progress, readingVoice, samePlace, type Place } from "@/lib/reader/model";
import { localId, positionWriter, resume, type SyncState } from "@/lib/reader/sync";
import { cleanText, pageSource, pauseAfter } from "@/lib/reader/flow";
import type { Current, TextSession } from "./audio-session";
import { ReadingSurface } from "./reading-surface";
import { MiniPlayer } from "./mini-player";
import { Hint } from "./hint";
import a from "./audio.module.css";
import { useActivity } from "./use-activity";
import type { ReadingMode, Turn } from "@/lib/reader/navigation";
import s from "./reader.module.css";

type Preferences = {
  theme: "Paper" | "Light" | "Night"; size: number; rate: number; voice: string;
  mode: ReadingMode; original: boolean;
};
const defaults: Preferences = { theme: "Paper", size: 21, rate: 1.15, voice: "", mode:"scroll", original:false };

export function Reader(props:TextSession & {mini:boolean; close:()=>void; report:(state:Current)=>void}) {
  // Preserve the open document and its sync queue across library route changes.
  const [{id,initial,profile}] = useState(props);
  const {mini,close,report} = props;
  const [jump,setJump] = useState(0);
  const writer = useRef<ReturnType<typeof positionWriter> | null>(null);
  const [sync, setSync] = useState<SyncState>("saved");
  const last = useRef(first);
  const prefsKey = localId("reader:prefs", profile?.id);
  const [book, setBook] = useState(initial);
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [epub,setEpub] = useState<Epub>();
  const [chapter,setChapter] = useState<Chapter>();
  const fragment = useRef<string | undefined>(undefined);
  const source = useMemo(()=>book && pageSource(book,doc,epub),[book,doc,epub]);
  const [record, setRecord] = useState(first);
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState(defaults);
  const [panel, setPanel] = useState<"settings" | "marks" | "contents" | null>(null);
  const panelTitle = panel === "contents" ? "Contents" : panel === "marks" ? "Bookmarks" : "Reading settings";
  const [groups, setGroups] = useState<string[][]>([]);
  const [loadedPage, setLoadedPage] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voice = readingVoice(voices, prefs.voice);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const {page, sentence, marks} = record;
  const loaded = ready && loadedPage === page;
  const text = loaded ? groups.flat() : [];
  const current = text[sentence] || "";
  const pages = book?.pages || 1;
  const showOriginal = !!doc && loaded && (prefs.original || !text.length);
  const here = (mark:Place)=>mark.page===page && (chapter ? chapter.locate(mark) : mark.sentence)===sentence;
  const marked = marks.some(here);
  const unit = epub ? "Section" : "Page";
  const activeTopic = panel==="contents" && epub && loaded ? epub.toc.reduce((match,topic,i)=>{
    if (topic.page!==page) return match;
    const start = topic.fragment ? chapter?.targets.get(topic.fragment) : 0;
    return match<0 || (start!==undefined && start<=sentence) ? i : match;
  },-1) : -1;
  const position = !loaded ? last.current.percent : record.percent === 100 ? 100 : epub ?
    epub.progress(page,sentence,text.length) : progress(record, pages, text.length);
  const {speaking, failed: activityFailed} = useActivity({
    book: id, user: profile?.id, cloud: !!profile && !!initial, page, playing, finished: position === 100,
    blocked: (mini && !playing) || !loaded || !!error || !!panel || sync === "conflict" || (!!epub && !chapter)
  });

  useEffect(() => {
    let live = true;
    let pdf: PDFDocumentProxy | undefined;
    let publication: Epub | undefined;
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
    }
    if (initial?.kind === "essay") {
      setReady(true);
    } else if (id === "ask-for-help" && !initial) {
      setError("Open the Align Reader link in your purchase email to read this book on this device.");
    } else {
      import("@/lib/reader/pdf").then(m => m.loadBook(id, initial, profile?.id)).then(result => {
        publication = "epub" in result ? result.epub : undefined;
        pdf = "doc" in result ? result.doc : undefined;
        if (!live) { void pdf?.destroy(); void publication?.close(); return; }
        setEpub(publication);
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
      void publication?.close();
    };
  }, [id, initial, profile, prefsKey]);

  useEffect(() => {
    if (!ready || !source) return;
    let live = true;
    source(page).then(({groups,chapter})=>{
      if (!live) return;
      const target = fragment.current;
      fragment.current = undefined;
      setChapter(chapter);
      setGroups(groups);
      const max = Math.max(0,groups.flat().length-1);
      setRecord(prev=>({...prev,anchor:undefined,sentence:chapter && target ?
        Math.min(chapter.targets.get(target) ?? 0,max) : chapter?.locate(prev) ?? Math.min(prev.sentence,max)}));
      setLoadedPage(page);
    }).catch(() => {
      if (!live) return;
      if (epub) {
        setChapter(undefined);
        setGroups([]);
        setLoadedPage(page);
        setNotice("Could not load this chapter. Try another chapter in Contents.");
        setPlaying(false);
      } else setError("This page could not be read. Try opening the PDF again.");
    });
    return () => { live = false; };
  }, [ready, source, epub, page]);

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
    if (!loaded || !book || (epub && !chapter)) return;
    const previous = last.current;
    const changed = !previous.updated || !samePlace(record, previous) ||
      previous.percent !== position || previous.marks !== record.marks;
    const saved = {...record, anchor:chapter?.anchors[record.sentence], percent: position,
      updated: changed ? Date.now() : previous.updated};
    last.current = saved;
    report({id,user:profile?.id,state:saved});
    try {
      localStorage.setItem("reader:v1:" + localId(id, profile?.id), JSON.stringify(saved));
      if (changed) writer.current?.save(saved);
    } catch { setStorageError(true); }
  }, [id, loaded, book, position, record, profile,chapter,epub,report]);

  useEffect(() => {
    if (ready) {
      try {localStorage.setItem(prefsKey, JSON.stringify(prefs));} catch {}
    }
  }, [ready, prefs, prefsKey]);

  const track = useCallback((place:Place)=>{
    fragment.current = undefined;
    setRecord(prev=>samePlace(prev,place) ? prev : {...prev,...place,anchor:undefined,percent:0});
  },[]);

  useEffect(() => {
    if (!playing || !loaded || current || (epub && !chapter)) return;
    // Skip cover leaves and scans, without losing their original page in the book.
    if (page+1 < pages) setRecord(r=>({...r,page:page+1,sentence:0,percent:0}));
    else {
      setPlaying(false);
      setNotice("No more readable text. Image-only pages need text recognition.");
    }
  },[epub,playing,loaded,current,chapter,page,pages]);

  useEffect(() => {
    if (!playing || !current || !supported || !loaded) return;
    const speech = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(cleanText(current));
    let timer:ReturnType<typeof setTimeout> | undefined;
    utterance.rate = prefs.rate;
    utterance.voice = voice;
    utterance.lang = utterance.voice?.lang || "en";
    let live = true;
    utterance.onstart = () => { if (live) speaking.current = true; };
    function advance() {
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
    utterance.onend = () => {
      if (!live) return;
      speaking.current = false;
      let count = 0;
      const paragraph = groups.some(group=>(count+=group.length)===sentence+1);
      timer = setTimeout(advance,pauseAfter(current,paragraph,prefs.rate));
    };
    utterance.onerror = () => {
      if (!live) return;
      speaking.current = false;
      setPlaying(false);
      setNotice("Speech stopped. Tap play or try another voice in settings.");
    };
    speech.speak(utterance);
    return () => {
      live = false;
      speaking.current = false;
      if (timer !== undefined) clearTimeout(timer);
      else speech.cancel();
    };
  }, [playing, current, prefs.rate, voice, page, sentence, pages, text.length, supported, loaded, speaking, groups]);

  function go(to: Place, target?:string) {
    setJump(n=>n+1);
    setNotice("");
    const same = loaded && page === to.page;
    fragment.current = same ? undefined : target;
    const next = same && chapter ? target ?
      Math.min(chapter.targets.get(target) ?? 0,Math.max(0,text.length-1)) : chapter.locate(to) : to.sentence;
    setRecord(r => ({...r, page: to.page, sentence: next, anchor:same ? undefined : to.anchor, percent: 0}));
  }

  function turn(direction:Turn) {
    const next = page + direction;
    if (!loaded || error || panel || next < 0 || next >= pages) return;
    go({page:next, sentence:0});
  }

  function bookmark() {
    const next = marked ? marks.filter(m=>!here(m)) : [...marks,{page,sentence,anchor:chapter?.anchors[sentence]}];
    if (!marked && (next.length>1000 || new TextEncoder().encode(JSON.stringify(next)).length>46000)) {
      setNotice("Bookmark limit reached. Remove a bookmark to add another.");
      return;
    }
    setRecord({...record,marks:next});
    setNotice("");
  }

  function togglePlay() {
    setNotice("");
    if (!playing && record.percent === 100) go({page: 0, sentence: 0});
    setPlaying(!playing);
  }

  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);

  useEffect(()=>{
    if (activeTopic>=0) dialog.current?.querySelector<HTMLElement>("[aria-current]")?.scrollIntoView({block:"center"});
  },[activeTopic]);

  useEffect(()=>{
    if (mini) setPanel(null);
    if (!mini && new URLSearchParams(location.search).has("listen") && supported) {
      setPlaying(true);
      window.history.replaceState(window.history.state,"",location.pathname);
    }
  },[mini,supported]);
  const step = pages > 1 ? epub ? "chapter" : "page" : "sentence";
  const previous = "Previous " + step, next = "Next " + step;
  const speed = <select title="Narration speed" aria-label="Narration speed" value={prefs.rate}
    onChange={e => setPrefs({...prefs,rate:+e.target.value})}>
    {[.75,1,1.1,1.15,1.25,1.4,1.5,1.75,2,2.5,3].map(n => <option key={n} value={n}>{n}x</option>)}
  </select>;
  const canPlay = supported && sync!=="conflict" && (!!current || (loaded && page+1<pages && (!!doc || !!chapter)));
  const canBack = loaded && (pages>1 ? page>0 : sentence>0);
  const canNext = loaded && (pages>1 ? page+1<pages : sentence+1<text.length);
  const back = ()=>pages>1 ? turn(-1) : go({page,sentence:sentence-1});
  const forward = ()=>pages>1 ? turn(1) : go({page,sentence:sentence+1});
  if (mini) return <div className={a.dock}><MiniPlayer id={id} title={book?.title ?? "Align Reader"} cover={book?.cover}
    status={error || notice || (sync==="conflict" ? "Choose a saved position" : !ready ? "Opening book..." :
      record.percent===100 ? "Finished" : (pages>1 ? unit+" "+(page+1) : "Sentence "+(sentence+1))+" · "+position+"%")}
    progress={position} playing={playing} disabled={!playing && !canPlay} toggle={togglePlay} step={step}
    back={canBack ? back : undefined} next={canNext ? forward : undefined} close={close}/></div>;
  return <div className={s.reader} data-theme={prefs.theme}>
    <header className={s.readerBar}>
      <Hint label="Minimize to library"><Link href="/library" prefetch={false}><ChevronDown/><span>Minimize</span></Link></Hint>
      <strong>{book?.title ?? "Align Reader"}</strong>
      <div>
        {doc && <Hint label={prefs.original ? "Show reading text" : "Show original PDF"}>
          <button disabled={!text.length} aria-pressed={prefs.original}
            onClick={() => setPrefs({...prefs,original:!prefs.original})}><FileText/></button></Hint>}
        {epub && <Hint label="Contents"><button onClick={()=>setPanel("contents")}><ListTree/></button></Hint>}
        <Hint label={marked ? "Remove bookmark" : "Bookmark position"}>
          <button disabled={!loaded || (!!epub && !chapter)} aria-pressed={marked} onClick={bookmark}><Bookmark fill={marked ? "currentColor" : "none"}/></button>
        </Hint>
        <Hint label="Bookmarks"><button onClick={() => setPanel("marks")}><BookMarked/></button></Hint>
        <Hint label="Reading settings"><button onClick={() => setPanel("settings")}><Settings2/></button></Hint>
      </div>
    </header>
    {error ? <p role="alert" className={s.paper}>{error}</p> : ready && book && source ?
      <ReadingSurface key={[prefs.original,prefs.size,prefs.mode].join(":")}
        book={book} doc={doc} source={source} page={page} sentence={sentence}
        original={prefs.original} continuous={prefs.mode==="scroll" && pages>1} size={prefs.size}
        jump={jump} playing={playing} go={go} turn={turn} track={track}
        finish={record.percent===100 ?
          <Link href="/library" className={s.finish}><Check size={17}/>Finished · Back to shelf</Link> :
          <button className={s.finish} onClick={() => {setPlaying(false);go({page:pages-1,sentence:page===pages-1 ? sentence : 0});setRecord(r=>({...r,percent:100}));}}><Check size={17}/>Mark as finished</button>}/>
      : <p role="status" className={s.paper}>Opening book...</p>}
    {ready && !error && <footer className={s.controls} aria-busy={!loaded}>
      {showOriginal && !text.length && <small role="status">No readable text here. {page+1<pages ? "Play skips this page." : "Audio unavailable."}</small>}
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
        <span aria-live={pages > 1 ? "polite" : "off"}>{pages > 1 ? `${unit} ${page+1} / ${pages}` : text.length ? `Sentence ${sentence+1} / ${text.length}` : unit+" 1"}</span>
        <input type="range" aria-label={pages > 1 ? unit : "Sentence"} min={1} max={pages > 1 ? pages : Math.max(1,text.length)}
          value={(pages > 1 ? page : sentence)+1} onChange={e => go(pages > 1 ? {page:+e.target.value - 1, sentence:0} : {page:0, sentence:+e.target.value - 1})}/>
        <span>{position}%</span>
        {speed}
      </div>
      <div className={s.player} data-reading-area>
        <button disabled={!canBack} onClick={back}><ChevronLeft/>{previous}</button>
        <Hint label={playing ? "Pause" : "Read aloud"}>
          <button className={s.play} disabled={!playing && !canPlay} onClick={togglePlay}>
            {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
          </button>
        </Hint>
        <button disabled={!canNext} onClick={forward}>{next}<ChevronRight/></button>
      </div>
    </footer>}
    <dialog className={s.panel} aria-label={panelTitle} ref={dialog} onClose={() => setPanel(null)} onClick={e => {
      if (e.target === dialog.current) setPanel(null);
    }}>
      <div>
        <header>{panelTitle}<Hint label="Close"><button onClick={() => setPanel(null)}><X/></button></Hint></header>
        {panel === "contents" ? <div className={s.contents}>
          {epub?.toc.map((topic,i)=><button key={i} aria-current={i===activeTopic ? "location" : undefined}
            onClick={()=>{go({page:topic.page,sentence:0},topic.fragment);setPanel(null);}}>
            <span>{i+1}</span>{topic.title}
          </button>)}
        </div> : panel === "marks" ? <>
          {!marks.length && <p>No bookmarks in this book yet.</p>}
          {marks.map(mark => <button className={s.mark} key={mark.page+":"+mark.sentence} onClick={() => {go(mark);setPanel(null);}}>
            <Bookmark size={16}/> {epub?.sections[mark.page]?.title ?? "Page "+(mark.page+1)} · Sentence {mark.sentence+1}
          </button>)}
        </> : <>
          {pages > 1 && <div role="group" aria-label="Page navigation">
            <div className={s.optionLabel}>Page navigation</div>
            <div className={s.options}>
              <button aria-pressed={prefs.mode==="scroll"} onClick={()=>setPrefs({...prefs,mode:"scroll"})}><Rows3/>Continuous scroll</button>
              <button aria-pressed={prefs.mode==="book"} onClick={()=>setPrefs({...prefs,mode:"book"})}><BookOpen/>Book</button>
            </div>
          </div>}
          {doc && <div className={s.options} role="group" aria-label="PDF view">
            <button aria-pressed={!prefs.original} onClick={()=>setPrefs({...prefs,original:false})}>Reading text</button>
            <button aria-pressed={prefs.original} onClick={()=>setPrefs({...prefs,original:true})}>Full page</button>
          </div>}
          <div className={s.options}>{(["Paper","Light","Night"] as const).map(theme =>
            <button key={theme} aria-pressed={theme === prefs.theme} onClick={() => setPrefs({...prefs,theme})}>{theme}</button>
          )}</div>
          {!showOriginal && <div className={s.options}>
            <Hint label="Smaller text"><button disabled={prefs.size <= 15} onClick={() => setPrefs({...prefs,size:prefs.size-2})}><Minus/></button></Hint>
            Text · {prefs.size}px
            <Hint label="Larger text"><button disabled={prefs.size >= 33} onClick={() => setPrefs({...prefs,size:prefs.size+2})}><Plus/></button></Hint>
          </div>}
          {pages>1 && !!text.length && <div className={s.options}>
            <Hint label="Previous sentence"><button disabled={!sentence} onClick={() => go({page,sentence:sentence-1})}><SkipBack/></button></Hint>
            Sentence {sentence+1} / {text.length}
            <Hint label="Next sentence"><button disabled={sentence+1>=text.length} onClick={() => go({page,sentence:sentence+1})}><SkipForward/></button></Hint>
          </div>}
          <label>Narration speed{speed}</label>
          <label>Reading voice<select value={voice?.voiceURI ?? "system"} onChange={e => setPrefs({...prefs,voice:e.target.value})}>
            <option value="system">Browser default (English)</option>
            {voices.map((v,i) => <option key={i} value={v.voiceURI}>{v.name} ({v.lang}){v.localService ? "" : " · Online"}</option>)}
          </select></label>
        </>}
      </div>
    </dialog>
  </div>;
}

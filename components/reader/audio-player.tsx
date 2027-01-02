"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bookmark, BookmarkCheck, Check, ChevronDown, Headphones, Moon, Pause, Play, Plus, RotateCcw, RotateCw, SkipBack, SkipForward } from "lucide-react";
import { ReaderHeader } from "./reader-header";
import { MiniPlayer } from "./mini-player";
import { Hint } from "./hint";
import { audioProgress, clock, runtime } from "@/lib/reader/audio";
import { first, samePlace, type Place, type RecordState } from "@/lib/reader/model";
import { localId, positionWriter, resume, type SyncState } from "@/lib/reader/sync";
import type { Session } from "./audio-session";
import { useActivity } from "./use-activity";
import r from "./reader.module.css";
import s from "./audio.module.css";

type Props = Session & {
  mini:boolean;
  close:()=>void;
  report:(current:{id:string;user?:string;state:RecordState})=>void;
};

export function AudioPlayer({book, tracks, profile, mini, close, report}:Props) {
  const [owner] = useState(profile);
  const [record,setRecord] = useState(() => {
    const saved = resume(book.id,owner);
    if (!tracks[saved.page]) return first;
    return {...saved, marks:saved.marks.filter(m => tracks[m.page])};
  });
  const latest = useRef(record);
  const writer = useRef<ReturnType<typeof positionWriter> | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [sync,setSync] = useState<SyncState>("saved");
  const [playing,setPlaying] = useState(false);
  const [waiting,setWaiting] = useState(false);
  const [error,setError] = useState("");
  const [speed,setSpeed] = useState(1);
  const [sleep,setSleep] = useState(0);
  const [seconds,setSeconds] = useState(record.sentence);
  const [actual,setActual] = useState(0);
  const [tab,setTab] = useState("Chapters");
  const {page,marks} = record;
  const track = tracks[page];
  const duration = actual || track.duration;
  const finished = record.percent === 100;
  const conflict = sync === "conflict";
  const marked = marks.some(m => m.page === page && m.sentence === seconds);
  const activity = useActivity({book:book.id, user:owner?.id,cloud:!!owner,page,
    playing,blocked:!playing || waiting || conflict,finished});

  useEffect(() => {
    report({id:book.id,user:owner?.id,state:record});
  }, [report,book.id,owner,record]);

  function save(next:RecordState) {
    latest.current = next;
    setRecord(next);
    try {
      localStorage.setItem("reader:v1:"+localId(book.id,owner?.id),JSON.stringify(next));
      writer.current?.save(next);
    } catch { setSync("offline"); }
  }

  function commit(place:Place, ended=false) {
    save({...latest.current,page:place.page,sentence:place.sentence,onShelf:true,updated:Date.now(),
      percent:ended ? 100 : audioProgress(tracks,place,book.duration)});
  }

  useEffect(() => {
    const media = audio.current!;
    const queue = owner ? positionWriter(book.id,owner,setSync) : null;
    writer.current = queue;
    queue?.start();
    const flush = () => {
      if (!media.paused && media.readyState && !media.seeking && !media.ended) {
        commit({page:latest.current.page,sentence:Math.floor(media.currentTime)});
      }
      void queue?.flush();
    };
    const online = () => void queue?.flush();
    window.addEventListener("online",online);
    window.addEventListener("pagehide",flush);
    document.addEventListener("visibilitychange",flush);
    return () => {
      flush();
      media.pause();
      media.removeAttribute("src");
      media.load();
      window.removeEventListener("online",online);
      window.removeEventListener("pagehide",flush);
      document.removeEventListener("visibilitychange",flush);
    };
  }, [book.id,owner]);

  useEffect(() => {
    if (conflict) audio.current?.pause();
  },[conflict]);

  useEffect(() => {
    if (!sleep) return;
    const timer = setTimeout(() => {audio.current?.pause(); setSleep(0);}, sleep*60000);
    return () => clearTimeout(timer);
  },[sleep]);

  function start(place:Place) {
    if (conflict) return;
    const media = audio.current!;
    setError("");
    setWaiting(true);
    const url = tracks[place.page].url;
    if (media.src !== url || media.error) {
      setActual(0);
      media.src = url;
      media.defaultPlaybackRate = speed;
    }
    media.playbackRate = speed;
    if (Math.floor(media.currentTime) !== place.sentence) media.currentTime = place.sentence;
    setSeconds(place.sentence);
    if (!samePlace(place,latest.current) || latest.current.percent === 100) commit(place);
    media.play().catch(e => {
      if (media.src !== url || e.name === "AbortError") return;
      setWaiting(false);
      setPlaying(false);
      setError("Playback failed. Retry or open the recording on LibriVox.");
    });
  }

  function toggle() {
    if (playing || waiting) {
      audio.current?.pause();
      setWaiting(false);
    } else start(finished ? {page:0,sentence:0} : {page,sentence:seconds});
  }

  function seek(to:number) {
    const sentence = Math.max(0, Math.min(Math.floor(duration)-1, Math.floor(to)));
    if (audio.current?.src === track.url) audio.current.currentTime = sentence;
    setSeconds(sentence);
    commit({page,sentence});
  }

  function bookmark() {
    const place = {page,sentence:seconds};
    save({...record,onShelf:true,marks:marked ? marks.filter(m => !samePlace(m,place)) : [...marks,place]});
  }

  const play = <Hint label={playing || waiting ? "Pause" : finished ? "Replay" : "Play"}>
    <button className={s.play} disabled={conflict} onClick={toggle}>
    {playing || waiting ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
    </button>
  </Hint>;
  const audioNode = <audio ref={audio} preload="none"
    onLoadedMetadata={e => {
      const media = e.currentTarget;
      if (Number.isFinite(media.duration)) {
        setActual(media.duration);
        if (media.currentTime >= media.duration) media.currentTime = Math.max(0,media.duration-1);
      }
    }}
    onWaiting={() => setWaiting(true)}
    onPlaying={() => {
      activity.speaking.current = true;
      setPlaying(true);setWaiting(false);
      if (!latest.current.onShelf || !latest.current.updated) {
        commit({page:latest.current.page,sentence:Math.floor(audio.current!.currentTime)});
      }
    }}
    onTimeUpdate={e => {
      const media = e.currentTarget;
      if (media.currentSrc !== tracks[latest.current.page].url || !media.readyState || media.seeking) return;
      const sentence = Math.floor(media.currentTime);
      setSeconds(sentence);
      if (!media.paused && Math.abs(sentence-latest.current.sentence)>=5) commit({page:latest.current.page,sentence});
    }}
    onPause={e => {
      const media = e.currentTarget;
      if (!media.paused) return;
      activity.speaking.current = false;setPlaying(false);setWaiting(false);
      if (latest.current.onShelf && !media.ended && media.readyState && !media.seeking && !conflict && media.currentSrc === track.url) {
        commit({page,sentence:Math.floor(media.currentTime)});
        void writer.current?.flush();
      }
    }}
    onEnded={() => {
      activity.speaking.current = false;
      setPlaying(false);
      if (page+1 < tracks.length) start({page:page+1,sentence:0});
      else {setWaiting(false);commit({page,sentence:Math.floor(duration)},true);}
    }}
    onError={() => {
      activity.speaking.current=false;setPlaying(false);setWaiting(false);
      setError("Audio unavailable. Retry or open the recording on LibriVox.");
    }}/>;

  return <div className={mini ? s.dock : r.shelf}>
    {audioNode}
    {mini ? <MiniPlayer {...book} progress={record.percent} playing={playing || waiting} disabled={conflict}
      toggle={toggle} close={close} step="track"
      status={error || (conflict ? "Choose a saved position" : track.title+" · "+clock(seconds))}
      back={page && !conflict ? ()=>start({page:page-1,sentence:0}) : undefined}
      next={page+1<tracks.length && !conflict ? ()=>start({page:page+1,sentence:0}) : undefined}/> : <>
      <ReaderHeader identity={profile?.identity}/>
      <div className={s.player}>
        <section className={s.info}>
          <img src={book.cover} alt=""/>
          <div>
            <span className={s.meta}><Headphones size={16}/>{book.genre} · {runtime(book.duration)}</span>
            <h1>{book.title}</h1>
            <p>{book.author}</p>
            <small>{book.narrator === "Multiple narrators" ? "Multiple narrators" : "Read by "+book.narrator}</small>
            <button className={s.save} disabled={conflict} aria-pressed={!!record.onShelf}
              title={record.onShelf ? "Remove from shelf" : "Add to shelf"}
              onClick={() => {
                audio.current?.pause();
                setWaiting(false);
                save({...latest.current,onShelf:!record.onShelf});
                void writer.current?.flush();
              }}>
              {record.onShelf ? <><Check size={16}/>On shelf</> : <><Plus size={16}/>Add to shelf</>}
            </button>
            <div className={s.sources}>
              <a href={book.source} target="_blank" rel="noreferrer">LibriVox <ArrowUpRight size={14}/></a>
              {book.text && <a href={book.text} target="_blank" rel="noreferrer">Read on Gutenberg <ArrowUpRight size={14}/></a>}
            </div>
          </div>
        </section>
        <section className={s.listen}>
          {conflict && <div role="alert" className={s.warning}>Another device saved a different position.
            <button onClick={()=>writer.current?.chooseLocal()}>Keep this one</button>
            <button onClick={()=>writer.current?.chooseRemote()}>Use cloud</button></div>}
          {sync === "offline" && <p role="status">Progress could not be synced.</p>}
          {activity.failed && <p role="status">Retrying activity sync...</p>}
          <div className={s.status}><span>Track {page+1} of {book.pages}</span><span>{record.percent}% played</span>
            <Hint label="Minimize player"><Link href="/library" className={s.minimize}><ChevronDown/>Minimize</Link></Hint>
          </div>
          <h2>{track.title}</h2>
          <input className={s.range} aria-label="Track position" type="range" min={0} max={Math.floor(duration)}
            value={seconds} disabled={conflict} onChange={e => seek(Number(e.target.value))}/>
          <div className={s.status}><span>{clock(seconds)}</span><span>{clock(duration)}</span></div>
          <div className={s.transport}>
            <Hint label="Previous track"><button disabled={!page || conflict} onClick={()=>start({page:page-1,sentence:0})}><SkipBack/></button></Hint>
            <Hint label="Back 15 seconds"><button disabled={conflict} onClick={()=>seek(seconds-15)}><RotateCcw/></button></Hint>
            {play}
            <Hint label="Forward 30 seconds"><button disabled={conflict} onClick={()=>seek(seconds+30)}><RotateCw/></button></Hint>
            <Hint label="Next track"><button disabled={page+1>=tracks.length || conflict} onClick={()=>start({page:page+1,sentence:0})}><SkipForward/></button></Hint>
          </div>
          {waiting && <p role="status">Buffering...</p>}
          {error && <p role="alert">{error} <button onClick={toggle}>Retry</button></p>}
          <div className={s.extras}>
            <select aria-label="Playback speed" value={speed} onChange={e=>{
              setSpeed(Number(e.target.value));audio.current!.playbackRate=Number(e.target.value);
            }}>{[0.5,0.75,1,1.25,1.5,1.75,2,2.5,3].map(v=><option key={v} value={v}>{v}x</option>)}</select>
            <label><Moon size={16}/><select aria-label="Sleep timer" value={sleep} onChange={e=>setSleep(Number(e.target.value))}>
              <option value="0">Sleep off</option>{[5,15,30,45,60].map(v=><option key={v} value={v}>{v} min</option>)}
            </select></label>
            <Hint label={marked ? "Remove bookmark" : "Bookmark time"}>
              <button disabled={conflict || (!marked && marks.length>=1000)}
                onClick={bookmark}>{marked ? <BookmarkCheck/> : <Bookmark/>}</button>
            </Hint>
          </div>
          <div className={r.filters}>
            {["Chapters","Bookmarks"].map(name => <button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>
              {name}{name==="Bookmarks" && " ("+marks.length+")"}
            </button>)}
          </div>
          <div className={s.tracks}>
            {tab==="Chapters" ? tracks.map((t,i)=><button key={t.url} disabled={conflict} aria-current={page===i}
              onClick={()=>start({page:i,sentence:0})}><span>{i+1}</span><b>{t.title}</b><span>{clock(t.duration)}</span></button>) :
              marks.length ? marks.map(m=><button key={m.page+":"+m.sentence} disabled={conflict} onClick={()=>start(m)}>
                <Bookmark size={15}/><b>{tracks[m.page].title}</b><span>{clock(m.sentence)}</span>
              </button>) : <p>No bookmarks yet.</p>}
          </div>
        </section>
      </div>
    </>}
  </div>;
}

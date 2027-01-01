"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpenText, ChevronLeft, ChevronRight, Headphones, Search, Shuffle, X } from "lucide-react";
import { audiobook, audiobooks, findAudio, runtime } from "@/lib/reader/audio";
import { resume } from "@/lib/reader/sync";
import type { ReaderProfile } from "@/lib/reader/positions";
import type { RecordState } from "@/lib/reader/model";
import { useCurrentAudio } from "./audio-session";
import r from "./reader.module.css";
import s from "./audio.module.css";

const picks = [
  ["lv-1968","A short listen on the habits of thought that shape our choices."],
  ["lv-959","Olaudah Equiano tells his own story of enslavement, seafaring and freedom."],
  ["lv-4469","Twelve cases from Baker Street, starting with a woman who outwits Sherlock Holmes."],
  ["lv-9814","Arnold Bennett asks what we could do with the hours we call spare."],
  ["lv-13708","A poet prepares to leave a city and answers questions about love, work and loss."]
];
const genres = Array.from(new Set(audiobooks.map(b => b.genre)));

export function Discover({profile}:{profile:ReaderProfile | null}) {
  const [index,setIndex] = useState(0);
  const [query,setQuery] = useState("");
  const [genre,setGenre] = useState("");
  const [length,setLength] = useState("");
  const [sort,setSort] = useState("");
  const [records,setRecords] = useState<Record<string,RecordState>>({});
  const current = useCurrentAudio();
  const router = useRouter();
  useEffect(() => {
    setRecords(Object.fromEntries(audiobooks.map(b => [b.id,resume(b.id,profile)])));
  }, [profile]);
  const featured = audiobook(picks[index][0])!;
  const books = findAudio(query,genre,length,sort);
  return <div className={r.shelf}>
    <header className={r.nav}><div className={r.wrap}>
      <Link className={r.logo} href="/library"><BookOpenText size={29}/>Align Reader</Link>
      <div className={r.tools}><Link href="/library">My library</Link><Link href="/library/activity">Activity</Link></div>
    </div></header>
    <div className={r.wrap}>
      <section className={s.feature} aria-label="Featured audiobooks">
        <img src={featured.cover} alt=""/>
        <div aria-live="polite">
          <span className={r.kicker}><Headphones size={17}/> Editor's pick · {runtime(featured.duration)}</span>
          <h2>{featured.title}</h2>
          <p>{picks[index][1]}</p>
          <div className={s.carousel}>
            <Link className={s.gold} href={"/library/"+featured.id}>Listen now</Link>
            <button title="Previous pick" onClick={() => setIndex((index+picks.length-1)%picks.length)}><ChevronLeft size={19}/></button>
            <span>{index+1} / {picks.length}</span>
            <button title="Next pick" onClick={() => setIndex((index+1)%picks.length)}><ChevronRight size={19}/></button>
          </div>
        </div>
      </section>
      <div className={r.heading}>
        <h1 className={s.title}>Discover audiobooks</h1>
        <label className={r.search}><Search size={17}/>
          <input aria-label="Find an audiobook" placeholder="Title, author or narrator" value={query} onChange={e => setQuery(e.target.value)}/>
          {query && <button title="Clear search" onClick={() => setQuery("")}><X size={16}/></button>}
        </label>
      </div>
      <div className={s.filters}>
        <select aria-label="Collection" value={genre} onChange={e=>setGenre(e.target.value)}>
          <option value="">All collections</option>{genres.map(name=><option key={name}>{name}</option>)}
        </select>
        <select aria-label="Length" value={length} onChange={e=>setLength(e.target.value)}>
          <option value="">Any length</option><option value="short">Under 2 hours</option>
          <option value="medium">2 to 6 hours</option><option value="long">6+ hours</option>
        </select>
        <select aria-label="Order" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="">Curated</option><option value="title">Title A-Z</option><option value="time">Shortest first</option>
        </select>
        <span role="status">{books.length} {books.length === 1 ? "title" : "titles"}</span>
        {!!books.length && <button title="Surprise me" onClick={() => {
          router.push("/library/"+books[Math.floor(Math.random()*books.length)].id);
        }}><Shuffle size={16}/>Surprise me</button>}
      </div>
      <div className={r.grid}>
        {books.map(b => {
          const saved = current?.id === b.id && current.user === profile?.id ? current.state : records[b.id];
          return <article key={b.id} className={r.item} data-kind="audio">
            <Link href={"/library/"+b.id} prefetch={false}>
              <span className={r.cover}><img src={b.cover} alt="" loading="lazy"/></span>
              <div className={r.description}>
                <h3>{b.title}</h3><p>{b.author}</p>
                <div className={s.meta}><Headphones size={14}/>{runtime(b.duration)}
                  {saved?.onShelf && <b>{saved.updated ? saved.percent+"%" : "Saved"}</b>}
                </div>
              </div>
            </Link>
          </article>;
        })}
      </div>
      {!books.length && <div className={r.empty}><p>No audiobooks match those filters.</p>
        <button onClick={()=>{setQuery("");setGenre("");setLength("");}}>Clear filters</button></div>}
      <footer className={r.foot}><a href="https://librivox.org/">Recordings by LibriVox volunteers</a>
        <a href="https://archive.org/">Audio hosted by Internet Archive</a></footer>
    </div>
  </div>;
}

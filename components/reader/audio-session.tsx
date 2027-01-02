"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Audiobook, Track } from "@/lib/reader/audio";
import type { ReaderProfile } from "@/lib/reader/positions";
import { Provider } from "@radix-ui/react-tooltip";
import type { Book, RecordState } from "@/lib/reader/model";
import { AudioPlayer } from "./audio-player";
import { Reader } from "./reader";

export type Session = {book:Audiobook; tracks:Track[]; profile:ReaderProfile | null};
export type TextSession = {id:string; initial?:Book; profile:ReaderProfile | null};
export type Current = {id:string; user?:string; state:RecordState};
type Playback = Session | TextSession;
const Open = createContext<(session:Playback | null) => void>(() => {});
export const useSession = () => useContext(Open);
const CurrentBook = createContext<Current | null>(null);
export const useCurrentAudio = () => useContext(CurrentBook);

export function OpenAudio({book, tracks, profile}:Session) {
  const open = useContext(Open);
  useEffect(() => { open({book,tracks,profile}); }, [open,book,tracks,profile]);
  return null;
}

export function OpenReader({id, initial, profile}:TextSession) {
  const open = useSession();
  useEffect(()=>{ open({id,initial,profile}); },[open,id,initial,profile]);
  return null;
}

export function AudioSession({children}:{children:ReactNode}) {
  const path = usePathname();
  const [session,open] = useState<Playback | null>(null);
  const [current,report] = useState<Current | null>(null);
  const mini = ["/library", "/library/discover", "/library/activity", "/library/leaderboard", "/library/challenges", "/library/clubs", "/library/profile"].includes(path);
  const id = session && ("book" in session ? session.book.id : session.id);
  const full = path === "/library/" + id;
  const key = id + ":" + session?.profile?.id;

  return <Provider delayDuration={300}><Open.Provider value={open}>
    <CurrentBook.Provider value={session && current?.id === id && current.user===session.profile?.id ? current : null}>
      {children}
    </CurrentBook.Provider>
    {session && (full || mini) && ("book" in session ?
      <AudioPlayer {...session} key={key} mini={mini} report={report} close={()=>open(null)}/> :
      <Reader {...session} key={key} mini={mini} report={report} close={()=>open(null)}/>)}
  </Open.Provider></Provider>;
}

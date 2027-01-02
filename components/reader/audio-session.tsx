"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Audiobook, Track } from "@/lib/reader/audio";
import type { ReaderProfile } from "@/lib/reader/positions";
import type { RecordState } from "@/lib/reader/model";
import { AudioPlayer } from "./audio-player";

export type Session = {book:Audiobook; tracks:Track[]; profile:ReaderProfile | null};
type Current = {id:string; user?:string; state:RecordState};
const Open = createContext<(session:Session) => void>(() => {});
const CurrentBook = createContext<Current | null>(null);
export const useCurrentAudio = () => useContext(CurrentBook);

export function OpenAudio({book, tracks, profile}:Session) {
  const open = useContext(Open);
  useEffect(() => { open({book,tracks,profile}); }, [open,book,tracks,profile]);
  return null;
}

export function AudioSession({children}:{children:ReactNode}) {
  const path = usePathname();
  const [session,open] = useState<Session | null>(null);
  const [current,report] = useState<Current | null>(null);
  const mini = ["/library", "/library/discover", "/library/activity", "/library/leaderboard", "/library/challenges", "/library/clubs", "/library/profile"].includes(path);
  const full = path === "/library/" + session?.book.id;
  useEffect(() => {
    if (!mini && !path.startsWith("/library/lv-")) open(null);
  }, [path,mini]);

  return <Open.Provider value={open}>
    <CurrentBook.Provider value={session && current?.id === session.book.id ? current : null}>
      {children}
    </CurrentBook.Provider>
    {session && (full || mini) && <AudioPlayer {...session} key={session.book.id+session.profile?.id}
      mini={mini} report={report} close={() => open(null)}/>}
  </Open.Provider>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowRight, Check, Flag, Medal, RefreshCw, Users } from "lucide-react";
import { changeChallenge } from "@/app/library/actions";
import { useToast } from "@/components/toast-provider";
import { shiftDay } from "@/lib/reader/activity";
import { challenges, type ChallengeTarget, type ChallengeWeek } from "@/lib/reader/challenges";
import { Account } from "./account";
import s from "./challenges.module.css";

const date = new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
function range(week:string) {
  return date.format(new Date(week)) + " – " + date.format(new Date(shiftDay(week,6)));
}

export function Challenges({user,week,data}:{user?:string; week:string; data:ChallengeWeek | null}) {
  const router = useRouter();
  const {showToast} = useToast();
  const [busy,start] = useTransition();
  const [editing,setEditing] = useState(false);
  const target = data?.target;
  const minutes = data?.minutes ?? 0;
  const complete = target && minutes >= target;

  useEffect(() => {
    function refresh() {
      if (!document.hidden && !busy) router.refresh();
    }
    const id = setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return () => {
      window.removeEventListener("focus",refresh);
      clearInterval(id);
    };
  },[router,busy]);

  function choose(next:ChallengeTarget | null) {
    if (!user || busy) return;
    if (!next && !confirm("Leave this week's challenge? Your reading time will stay in Activity.")) return;
    start(async () => {
      try {
        const error = await changeChallenge(user,week,next);
        if (error) return showToast({tone:"error",message:error});
        setEditing(false);
        router.refresh();
        showToast({tone:"success",message:!next ? "You left this week's challenge." :
          target ? "Weekly target changed." : "You joined this week's challenge."});
      } catch {
        showToast({tone:"error",message:"Could not save your challenge. Check your connection."});
      }
    });
  }

  return <div className={s.page}>
    <div className={s.row}>
      <h1>Weekly challenges</h1>
      <button title="Refresh challenges" aria-label="Refresh challenges" disabled={busy} onClick={()=>start(()=>router.refresh())}>
        <RefreshCw size={15}/>Refresh
      </button>
    </div>
    <section className={s.banner}>
      <span>{complete ? <Medal size={19}/> : <Flag size={17}/>} {range(week)}</span>
      {user && !data ? <p role="alert">Challenges are unavailable right now. Please refresh to try again.</p> :
        target ? <>
          <h2>{complete ? "Challenge complete" : (target-minutes)+" min to go"}</h2>
          <progress aria-label="Weekly challenge" value={Math.min(minutes,target)} max={target}/>
          <p>{minutes} of {target} minutes this week</p>
          <Link href="/library">{complete ? "Back to library" : "Keep reading"} <ArrowRight size={16}/></Link>
        </> : <>
          <h2>Pick your pace</h2>
          <p>{user ? minutes ? "Your "+minutes+" min this week count toward any target you choose." :
            "Read or listen at your own pace. Every minute counts." :
            "Sign in to join a challenge and track your reading and listening across devices."}</p>
          {!user && <Account profile={null} books={[]}/>}
        </>}
    </section>
    {target && <div className={s.manage}>
      <span><Users size={16}/>{(data.counts[target] ?? 1) === 1 ? "1 reader" : data.counts[target]+" readers"} at this target</span>
      <button disabled={busy} onClick={()=>setEditing(!editing)}>{editing ? "Cancel" : "Change target"}</button>
      <button disabled={busy} onClick={()=>choose(null)}>Leave</button>
    </div>}
    {(!user || data) && <>
      {(!target || editing) && <section className={s.options} aria-label="Weekly targets">
        {challenges.map(option => {
          const count = data?.counts[option.minutes] ?? 0;
          const selected = option.minutes === target;
          return <div key={option.minutes} data-current={selected}>
            <h2>{option.minutes} min</h2>
            <p>{option.pace}</p>
            {data && <>
              <span><Users size={15}/>{count} {count === 1 ? "reader" : "readers"} joined</span>
              <button disabled={busy || selected} onClick={()=>choose(option.minutes)}>
                {selected ? <><Check size={16}/>Current target</> :
                  <>{target ? "Switch to" : "Join"} {option.minutes} min <ArrowRight size={16}/></>}
              </button>
            </>}
          </div>;
        })}
      </section>}
      <section className={s.rules}>
        <h2>What counts?</h2>
        <p>Only the weekly total matters. Read or listen on any day, with no daily cap.
          We count time saved to your account since Monday, excluding guest sessions and device-only books.
          A new challenge week starts every Monday at midnight in Lagos.</p>
        <p>Other readers see only how many people joined each target. Your progress is private.
          Joining a challenge won&apos;t put you on the <Link href="/library/leaderboard">leaderboard</Link>.</p>
      </section>
    </>}
    {!!data?.history.length && <section className={s.history}>
      <h2>Past challenges</h2>
      {data.history.map(item=><div key={item.week}>
        <span>{range(item.week)} · {item.week.slice(0,4)}</span>
        <span>{item.minutes} / {item.target} min</span>
        {item.minutes >= item.target ? <b><Medal size={17}/>Completed</b> : <span>Ended</span>}
      </div>)}
    </section>}
    <div className={s.row}>
      <Link className={s.back} href="/library">My library <ArrowRight size={16}/></Link>
      <Link className={s.back} href="/library/clubs" prefetch={false}><Users size={16}/> Friends &amp; clubs</Link>
    </div>
  </div>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowRight, Medal, Pencil, RefreshCw } from "lucide-react";
import { updateParticipation } from "@/app/library/actions";
import { useToast } from "@/components/toast-provider";
import { shiftDay } from "@/lib/reader/activity";
import { validAlias, type WeeklyBoard } from "@/lib/reader/leaderboard";
import s from "./leaderboard.module.css";

function label(day:string) {
  return new Date(day).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
}

export function Leaderboard({user,board}:{user:string;board:WeeklyBoard}) {
  const router = useRouter();
  const {showToast} = useToast();
  const [editing,setEditing] = useState(false);
  const [alias,setAlias] = useState("");
  const [busy,start] = useTransition();
  const me = board.entries.find(entry => entry.mine);
  const leaders = board.entries.slice(0,25);
  const max = leaders[0]?.minutes || 1;

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !editing && !busy) router.refresh();
    };
    const id = setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return () => {
      window.removeEventListener("focus",refresh);
      clearInterval(id);
    };
  },[editing,busy,router]);

  function update(next:string | null) {
    if (next === null && !confirm("Leave the leaderboard? Your private reading history will stay intact.")) return;
    start(async () => {
      try {
        const error = await updateParticipation(user,next);
        if (error) return showToast({message:error,tone:"error"});
        setEditing(false);
        showToast({tone:"success",message:!next ? "You left the leaderboard." :
          board.alias ? "Alias updated." : "You joined the leaderboard."});
        router.refresh();
      } catch {
        showToast({message:"Could not update the leaderboard. Check your connection.",tone:"error"});
      }
    });
  }

  return <>
    <div className={s.period}>
      <span>{label(board.week)} &ndash; {label(shiftDay(board.week,6))} · {board.count} ranked {board.count===1?"reader":"readers"}</span>
      <button onClick={()=>start(()=>router.refresh())} disabled={busy} title="Refresh standings"><RefreshCw size={16}/>Refresh</button>
    </div>
    <section className={s.panel}>
      {editing ? <form onSubmit={e=>{e.preventDefault();update(alias);}}>
        <label htmlFor="alias">Leaderboard alias</label>
        <p>Only signed-in readers can see your alias, rank and weekly minutes.
          This includes activity already recorded this week. You stay enrolled until you leave.</p>
        <div className={s.actions}>
          <input id="alias" autoFocus autoComplete="off" value={alias} disabled={busy} required maxLength={24}
            aria-describedby="alias-format" onChange={e=>setAlias(e.target.value)}/>
          <button className={s.gold} disabled={busy || !validAlias(alias)}>
            {busy ? "Saving..." : board.alias ? "Save alias" : "Join leaderboard"}
          </button>
          <button type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button>
        </div>
        <small id="alias-format">3 to 24 letters, numbers or underscores. Start with a letter (A-Z).</small>
      </form> : <>
        <div>
          <h2>{board.alias ? "Your week" : "Join the weekly leaderboard"}</h2>
          {board.alias ? <p><b>{board.alias}</b> · {me ? "Rank "+me.place+" · "+me.minutes+" min" :
            "Your rank appears after one active minute this week."}</p> :
            <p>You’re private. Choose an alias to share your weekly score.</p>}
        </div>
        <div className={s.actions}>
          <button className={s.gold} disabled={busy} onClick={()=>{setEditing(true);setAlias(board.alias ?? "");}}>
            {board.alias ? <><Pencil size={15}/>Edit alias</> : <>Join <ArrowRight size={16}/></>}
          </button>
          {board.alias && <button disabled={busy} onClick={()=>update(null)}>Leave</button>}
        </div>
      </>}
    </section>
    {!leaders.length ? <section className={s.empty}>
      <h2>No rankings yet this week</h2>
      <Link href="/library">Start reading <ArrowRight size={16}/></Link>
    </section> : <table aria-label="Weekly standings">
      <thead><tr><th scope="col">Rank</th><th scope="col">Reader</th><th scope="col">Minutes</th></tr></thead>
      <tbody>{leaders.map(row=><tr key={row.alias} data-mine={row.mine}>
        <td>{row.place <= 3 && <Medal size={18} aria-hidden="true"/>}{row.place}</td>
        <th scope="row"><span>{row.alias}</span>{row.mine && <small>You</small>}</th>
        <td><span className={s.meter}><i style={{width:100*row.minutes/max+"%"}}/></span>{row.minutes}</td>
      </tr>)}</tbody>
    </table>}
    {board.count>25 && <p>Showing the first 25 of {board.count} ranked readers.</p>}
  </>;
}

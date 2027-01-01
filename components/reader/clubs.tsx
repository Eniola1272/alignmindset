"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Flag, Link2, RefreshCw, UserMinus, UserPlus, Users } from "lucide-react";
import { clubAction } from "@/app/library/clubs/actions";
import { useToast } from "@/components/toast-provider";
import { challenges } from "@/lib/reader/challenges";
import { clubLabel, validClubId, type Club, type ClubCommand, type Invitation } from "@/lib/reader/clubs";
import { Account } from "./account";
import s from "./clubs.module.css";

const disclosure = "Until you leave, members see your alias and weekly reading and listening minutes up to the goal. Time since Monday counts. Your books and email stay private.";

function Alias() {
  return <label>Your alias
    <input name="alias" required minLength={3} maxLength={24} pattern="[A-Za-z][A-Za-z0-9_]{2,23}"
      autoComplete="off" placeholder="e.g. Booklover" aria-describedby="alias-help"/>
    <small id="alias-help">3 to 24 letters, numbers or underscores. Start with a letter (A-Z).</small>
  </label>;
}

export function Clubs({user,clubs,joined}:{user?:string; clubs:Club[] | null; joined?:string}) {
  const router = useRouter();
  const {showToast} = useToast();
  const [busy,start] = useTransition();
  const [invite,setInvite] = useState("");
  const [preview,setPreview] = useState<Invitation | string | null>(null);
  const [create,setCreate] = useState<"club" | "friend" | null>(null);
  const [selected,select] = useState(joined ?? "");
  const active = clubs?.find(c=>c.id===selected) ?? clubs?.[0];

  useEffect(()=>{
    function readInvite() {
      const token = new URLSearchParams(location.hash.slice(1)).get("invite") ?? "";
      setInvite(token);
      setPreview(null);
      setCreate(null);
    }
    readInvite();
    window.addEventListener("hashchange",readInvite);
    return ()=>window.removeEventListener("hashchange",readInvite);
  },[]);

  useEffect(()=>{
    if (!user || !invite) return;
    let live = true;
    if (!validClubId(invite)) { setPreview("Invalid invitation link."); return; }
    clubAction(user,{action:"preview",invite}).then(result=>{
      if (live) setPreview(result.preview ?? result.error ?? "Invitation unavailable.");
    }).catch(()=>{if (live) setPreview("Unable to load the invitation. Reload and try again.");});
    return ()=>{ live = false; };
  },[invite,user]);

  useEffect(()=>{
    if (!user || busy || create || invite) return;
    const refresh = ()=>{if (!document.hidden) router.refresh();};
    window.addEventListener("focus",refresh);
    const id = setInterval(refresh,60000);
    return ()=>{window.removeEventListener("focus",refresh);clearInterval(id);};
  },[user,busy,create,invite,router]);

  function cancel() {
    if (invite) window.history.replaceState(window.history.state,"",location.pathname);
    setInvite("");
    setPreview(null);
    setCreate(null);
  }

  function run(command:ClubCommand, message:string, confirmation?:string) {
    if (!user || busy || (confirmation && !confirm(confirmation))) return;
    start(async ()=>{
      try {
        const result = await clubAction(user,command);
        if (result.error) return showToast({tone:"error",message:result.error});
        if (result.id) select(result.id);
        if (command.action === "join") {
          // A new invitation may have changed only the fragment on an already open page.
          location.replace("/library/clubs?joined="+result.id);
          return;
        } else {
          cancel();
          router.refresh();
        }
        showToast({tone:"success",message});
      } catch {
        showToast({tone:"error",message:"Could not save changes. Check your connection."});
      }
    });
  }

  function copy(token:string) {
    const url = location.origin+"/library/clubs#invite="+token;
    if (!navigator.clipboard) return void window.prompt("Copy this private invitation",url);
    navigator.clipboard.writeText(url).then(()=>showToast({tone:"success",message:"Invitation link copied."}))
      .catch(()=>window.prompt("Copy this private invitation",url));
  }

  const friend = active && !active.name;
  const paired = friend && active.members.length === 2;
  const leave = paired ? "Remove friend" : friend ? "Cancel invitation" : active?.owner ? "Delete club" : "Leave club";

  return <div className={s.page}>
    <div className={s.heading}>
      <h1>Friends &amp; clubs</h1>
      {user && !create && !invite && <button title="Refresh clubs" aria-label="Refresh clubs" disabled={busy}
        onClick={()=>start(()=>router.refresh())}><RefreshCw size={17}/></button>}
    </div>
    {!user ? <section className={s.guest}>
      <h2>{invite ? "You have a reading invitation" : "Read together"}</h2>
      <p>{invite ? "Sign in to review the invitation before joining." :
        "Sign in to invite a friend or start a private reading club."}</p>
      <Account books={[]} profile={null} clubInvite={invite}/>
    </section> : !clubs ? <p role="alert">Clubs are unavailable. Please refresh to try again.</p> :
    invite ? <section className={s.editor}>
      {!preview || typeof preview === "string" ? <>
        <p role="status">{preview ?? "Checking invitation..."}</p>
        <button onClick={cancel}>Back to clubs</button>
      </> : <form onSubmit={e=>{
        e.preventDefault();
        const alias = String(new FormData(e.currentTarget).get("alias"));
        run({action:"join",invite,alias},preview.name ? "Club joined." : "Friend added.");
      }}>
        <h2>{preview.name ?? "Read with "+preview.host}</h2>
        <p>Invited by {preview.host} · {preview.target} min per person each week</p>
        <Alias/>
        <p>{disclosure}</p>
        <div className={s.buttons}>
          <button className={s.primary} disabled={busy}>{preview.name ? "Join club" : "Accept friend"}</button>
          <button type="button" disabled={busy} onClick={cancel}>Not now</button>
        </div>
      </form>}
    </section> : create ? <section className={s.editor}>
      <form onSubmit={e=>{
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        run({action:"create",name:create==="club" ? String(form.get("name")).trim() : null,
          alias:String(form.get("alias")),target:Number(form.get("target"))},"Your invitation is ready.");
      }}>
        <h2>{create==="club" ? "Start a private club" : "Invite a friend"}</h2>
        {create==="club" && <label>Club name<input name="name" required minLength={3} maxLength={50} placeholder="Sunday Book Club"/></label>}
        <Alias/>
        <fieldset>
          <legend>Weekly goal per person</legend>
          {challenges.map(({minutes})=><label key={minutes}>
            <input type="radio" name="target" value={minutes} defaultChecked={minutes===120}/>{minutes} min
          </label>)}
        </fieldset>
        <p>{disclosure}</p>
        <div className={s.buttons}>
          <button className={s.primary} disabled={busy}>{create==="club" ? "Create club" : "Create invitation"}</button>
          <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
        </div>
      </form>
    </section> : <>
      <section className={s.intro}>
        {!active && <><h2>Read together</h2>
          <p>Set a weekly goal with one friend or invite a whole reading group.</p></>}
        <div className={s.buttons}>
          <button className={s.primary} disabled={busy} onClick={()=>setCreate("friend")}><UserPlus size={17}/>Invite a friend</button>
          <button disabled={busy} onClick={()=>setCreate("club")}><Users size={17}/>Start a club</button>
        </div>
      </section>
      {active && <div className={s.layout}>
        <nav aria-label="Friends and clubs">
          {["Friends","Clubs"].map(group=>{
            const entries = clubs.filter(c=>group==="Clubs" ? !!c.name : !c.name);
            return !!entries.length && <div key={group}>
              <h3>{group}</h3>
              {entries.map(c=><button key={c.id} disabled={busy} aria-pressed={c.id===active.id} onClick={()=>select(c.id)}>
                <b>{clubLabel(c)}</b>
                <small>{c.target} min weekly · {c.name ? c.members.length+" "+(c.members.length===1?"member":"members") :
                  c.members.length===2 ? "Connected" : c.members[0].alias}</small>
              </button>)}
            </div>;
          })}
        </nav>
        <section className={s.detail} aria-label="Shared progress">
          <div className={s.summary}>
            <span><Flag size={16}/>Weekly goal · {active.target} min each</span>
            <h2>{paired ? "You and "+clubLabel(active) : clubLabel(active)}</h2>
            <p>{active.members.filter(m=>m.minutes>=active.target).length} of {active.members.length} finished · Resets Monday, Lagos time</p>
          </div>
          {active.members.map(m=><div className={s.member} key={m.id}>
            <div>
              <b>{m.alias}{m.mine ? " (you)" : m.owner && !friend ? " (host)" : ""}</b>
              <span>{m.minutes===active.target ? <><Check size={16}/>Complete</> : m.minutes+" / "+active.target+" min"}</span>
              <progress aria-label={m.alias+" weekly minutes"} max={active.target} value={m.minutes}/>
            </div>
            {!friend && !m.mine && active.owner && <button title={"Remove "+m.alias} aria-label={"Remove "+m.alias}
              disabled={busy} onClick={()=>run({action:"remove",id:active.id,member:m.id},"Member removed.",
                "Remove "+m.alias+" and revoke any outstanding invitation?")}><UserMinus size={16}/></button>}
          </div>)}
          {active.owner && !paired && <div className={s.share}>
            {active.invite && active.expires ? <>
              <div className={s.buttons}>
                <button className={s.primary} disabled={busy} onClick={()=>copy(active.invite!)}><Copy size={16}/>Copy invite link</button>
                <button disabled={busy} onClick={()=>run({action:"revoke",id:active.id},"Invitation revoked.")}>Revoke link</button>
              </div>
              <p>This link admits one person. Share it privately. Expires {new Date(active.expires).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Africa/Lagos"})}.</p>
            </> : <button className={s.primary} disabled={busy}
              onClick={()=>run({action:"invite",id:active.id},"Invitation created.")}><Link2 size={16}/>Create invite link</button>}
          </div>}
          <button className={s.leave} disabled={busy} onClick={()=>run({action:"leave",id:active.id}, "Connection removed.",
            leave+"? "+(active.owner && !friend ? "All members will lose access. " : "")+"Private activity stays intact.")}>{leave}</button>
        </section>
      </div>}
    </>}
  </div>;
}

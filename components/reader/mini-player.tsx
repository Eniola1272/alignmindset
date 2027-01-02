"use client";

import Link from "next/link";
import { ChevronUp, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { Hint } from "./hint";
import s from "./audio.module.css";

export function MiniPlayer({id,title,cover,status,progress,playing,disabled,toggle,step,back,next,close}:{
  id:string; title:string; cover?:string; status:string; progress:number; playing:boolean;
  disabled:boolean; toggle:()=>void; step:string; back?:()=>void; next?:()=>void; close:()=>void;
}) {
  return <section className={s.bar} aria-label="Mini player">
    <div className={s.played} style={{width:progress+"%"}}/>
    {cover && <img src={cover} alt=""/>}
    <Hint label="Expand reader">
      <Link href={"/library/"+id} prefetch={false}>
        <ChevronUp size={19}/><div><b>{title}</b><span>{status}</span></div>
      </Link>
    </Hint>
    <Hint label={"Previous "+step}><button disabled={!back} onClick={back}><SkipBack size={19}/></button></Hint>
    <Hint label={playing?"Pause":"Play"}><button className={s.play} disabled={disabled} onClick={toggle}>
      {playing ? <Pause size={19} fill="currentColor"/> : <Play size={19} fill="currentColor"/>}
    </button></Hint>
    <Hint label={"Next "+step}><button disabled={!next} onClick={next}><SkipForward size={19}/></button></Hint>
    <Hint label="Close player"><button onClick={close}><X size={19}/></button></Hint>
  </section>;
}

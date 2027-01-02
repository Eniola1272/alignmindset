"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Book, Place } from "@/lib/reader/model";
import type { ReadingPage, pageSource } from "@/lib/reader/flow";
import type { Turn } from "@/lib/reader/navigation";
import { usePageTurns } from "./use-page-turns";
import s from "./reader.module.css";

function Illustration({image,alt}:{image:Blob;alt?:string}) {
  const [url,setUrl] = useState("");
  useEffect(()=>{
    const src = URL.createObjectURL(image);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[image]);
  return url ? <img className={s.illustration} src={url} alt={alt ?? ""}/> : null;
}

function Original({doc,index}:{doc:PDFDocumentProxy; index:number}) {
  const frame = useRef<HTMLDivElement>(null);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    let live = true;
    import("@/lib/reader/pdf").then(m=>live ? m.renderPage(doc,index,Math.min(1480,window.innerWidth*2)) : null)
      .then(canvas=>{if (live && canvas) frame.current?.replaceChildren(canvas);})
      .catch(()=>{if (live) setFailed(true);});
    return ()=>{live=false;};
  },[doc,index]);
  return failed ? <p role="alert">Could not display page {index+1}.</p> :
    <div ref={frame} role="img" aria-label={"PDF page "+(index+1)}/>;
}

type Props = {
  book:Book; doc?:PDFDocumentProxy; source:ReturnType<typeof pageSource>;
  page:number; sentence:number; playing:boolean; continuous:boolean; original:boolean;
  size:number; jump:number; turn:(direction:Turn)=>void; go:(to:Place)=>void;
  track:(to:Place)=>void; finish:ReactNode;
};

function Leaf({index,active,options}:{index:number;active:number;options:Props}) {
  const {book,doc,source,size,original,go,finish} = options;
  const [data,setData] = useState<ReadingPage>();
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    let live = true;
    source(index).then(result=>{if (live) setData(result);}).catch(()=>{if (live) setFailed(true);});
    return ()=>{live=false;};
  },[source,index]);
  if (failed) return <p role="alert">Could not load section {index+1}.</p>;
  if (!data) return <div className={s.loadingPage} role="status">Loading...</div>;
  const {groups,chapter} = data;
  const picture = doc && (original || !groups.length);
  let n = 0;
  return <article className={picture ? s.original : s.paper} style={{fontSize:size}} data-page={index}>
    {picture ? <Original doc={doc} index={index}/> : <>
      {index===0 && <><small>{book.author}</small><h1>{book.title}</h1></>}
      {chapter && index>0 && <small>Section {index+1} of {book.pages}</small>}
      {chapter && !groups.length && <p>No readable text in this section.</p>}
      {groups.map((group,i)=>{
        const block = chapter?.blocks[i];
        if (block?.image) return <Illustration key={i} image={block.image} alt={block.alt}/>;
        const Tag = block?.heading ? "h2" : "p";
        return <Tag key={i}>{group.map(part=>{
          const sentence = n++;
          return <span key={sentence} data-active={sentence===active} onClick={()=>{
            if (!window.getSelection()?.toString()) go({page:index,sentence});
          }}>{part} </span>;
        })}</Tag>;
      })}
    </>}
    {index===book.pages-1 && finish}
  </article>;
}

export function ReadingSurface(options:Props) {
  const {book,page,sentence,playing,continuous,turn,size,original,jump,track} = options;
  const view = useRef<HTMLDivElement>(null);
  const manual = useRef(false);
  const turns = usePageTurns(page,turn);
  const list = useVirtualizer({
    count:continuous ? book.pages : 0, getScrollElement:()=>view.current,
    estimateSize:()=>original ? 650 : 1100, overscan:2, useFlushSync:false
  });
  const rows = list.getVirtualItems();
  const start = continuous ? rows.find(row=>row.index===page)?.start : 0;
  const [measured,setMeasured] = useState(-1);
  useLayoutEffect(()=>{ manual.current=false; },[jump,playing]);

  // Seek only for explicit navigation or narration. Position updates caused by
  // a scroll must never drive the viewport back to the saved sentence.
  useLayoutEffect(()=>{
    const area = view.current;
    if (!area || (manual.current && !playing)) return;
    const leaf = area.querySelector<HTMLElement>('[data-page="'+page+'"]');
    if (!leaf) {
      if (continuous && start===undefined) list.scrollToIndex(page,{align:"start"});
      return;
    }
    const target = leaf.querySelector<HTMLElement>("[data-active=true]");
    const node = sentence && target ? target : leaf;
    const offset = node.getBoundingClientRect().top-area.getBoundingClientRect().top;
    if (!playing || offset<0 || offset>area.clientHeight*.73) {
      area.scrollTop += offset - (node===leaf ? 0 : area.clientHeight*.22);
    }
  },[page,sentence,continuous,playing,start,list,size,original,jump,measured]);

  useEffect(()=>{
    const area = view.current!;
    const observer = new MutationObserver(()=>{
      if (area.querySelector('[data-page="'+page+'"]')) setMeasured(page);
    });
    observer.observe(area,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[page]);

  useEffect(()=>{
    const area = view.current!;
    if (playing) return;
    let timer:ReturnType<typeof setTimeout>;
    function update() {
      if (!manual.current) return;
      const top = area.getBoundingClientRect().top;
      const bottom = area.scrollTop>0 && area.scrollHeight-area.clientHeight-area.scrollTop<2;
      const line = top + (bottom ? area.clientHeight-1 : area.clientHeight*.24);
      const leaves = Array.from(area.querySelectorAll<HTMLElement>("[data-page]"));
      const leaf = leaves.find(el=>{
        const rect = el.getBoundingClientRect();
        return rect.top<=line && rect.bottom>line;
      });
      if (!leaf) return;
      const spans = Array.from(leaf.querySelectorAll("[data-active]"));
      const n = spans.findIndex(span=>span.getBoundingClientRect().bottom>line);
      track({page:Number(leaf.dataset.page),sentence:area.scrollTop<8 ? 0 : n<0 ? Math.max(0,spans.length-1) : n});
    }
    function schedule() {
      clearTimeout(timer);
      if (manual.current) timer=setTimeout(update,90);
    }
    area.addEventListener("scroll",schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(area,{childList:true,subtree:true});
    return ()=>{area.removeEventListener("scroll",schedule);clearTimeout(timer);observer.disconnect();};
  },[playing,track]);

  function startScroll(){ manual.current=!playing; }
  return <div className={s.viewport} data-reading-area ref={view} tabIndex={0} {...turns}
    onWheel={startScroll} onTouchMove={startScroll} onPointerDown={startScroll}
    onKeyDown={e=>{
      if (["PageDown","PageUp","ArrowDown","ArrowUp","Home","End"," "].includes(e.key)) startScroll();
      turns.onKeyDown(e);
    }}>
    {continuous ? <div className={s.flow} style={{height:list.getTotalSize()}}>
      {rows.map(row=><div key={row.key} data-index={row.index} ref={list.measureElement}
        style={{transform:"translateY("+row.start+"px)"}}>
        <Leaf index={row.index} active={page===row.index ? sentence : -1} options={options}/>
      </div>)}
    </div> : <Leaf key={page} index={page} active={sentence} options={options}/>}
  </div>;
}

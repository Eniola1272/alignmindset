"use client";

import { useRef, useState } from "react";
import { BookOpen, CloudUpload, FileText, FolderOpen, Plus, X } from "lucide-react";
import s from "./reader.module.css";

const formats = [
  {label:"Choose PDF", mime:"application/pdf", ext:".pdf", Icon:FileText},
  {label:"Choose EPUB", mime:"application/epub+zip", ext:".epub", Icon:BookOpen},
  {label:"Browse all files", mime:"", ext:"", Icon:FolderOpen}
];

type Picker = (options: {
  startIn: "downloads";
  types: {accept: Record<string, string[]>}[];
}) => Promise<FileSystemFileHandle[]>;

export function AddBook({cloud, busy, syncing, add}: {
  cloud:boolean; busy:boolean; syncing:boolean; add:(file:File)=>Promise<void>
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState(false);

  function selected(file?:File) {
    if (!file || !modal.current?.open) return;
    modal.current.close();
    void add(file);
  }

  async function choose({mime,ext}:typeof formats[number]) {
    setError(false);
    const browser = window as Window & {showOpenFilePicker?: Picker};
    if (mime && browser.showOpenFilePicker) {
      setWaiting(true);
      try {
        const [handle] = await browser.showOpenFilePicker({
          startIn:"downloads", types:[{accept:{[mime]:[ext]}}]
        });
        selected(await handle.getFile());
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) setError(true);
      } finally { setWaiting(false); }
    } else if (input.current) {
      // A single document MIME avoids ambiguous mixed media intents on Android.
      if (mime) input.current.accept = mime;
      else input.current.removeAttribute("accept");
      input.current.value = "";
      input.current.click();
    }
  }

  return <>
    <button className={s.add} disabled={busy || syncing} aria-haspopup="dialog"
      title={cloud ? "Add a PDF or EPUB to your private cloud library" : "Add a PDF or EPUB to this device"}
      onClick={() => {setError(false); modal.current?.showModal();}}>
      {cloud ? <CloudUpload size={18}/> : <Plus size={18}/>}{syncing ? "Syncing..." : "Add book"}
    </button>
    <dialog className={s.auth} ref={modal} aria-labelledby="add-title"
      onClick={e=>{if (e.target === modal.current) modal.current.close();}}>
      <div>
        <button className={s.dismiss} title="Close" onClick={()=>modal.current?.close()}><X size={20}/></button>
        <h2 id="add-title">Add a book</h2>
        <p>{cloud ? "Private cloud library" : "This browser only"} · Up to 50 MB</p>
        <input hidden type="file" ref={input} onChange={e=>selected(e.target.files?.[0])}/>
        {formats.map(format=><button key={format.label} className={format.mime ? s.secondary : s.primary}
          disabled={waiting} onClick={()=>choose(format)}><format.Icon size={18}/>{format.label}</button>)}
        {error && <p role="alert" className={s.failure}>Could not open this file. Try Browse all files.</p>}
      </div>
    </dialog>
  </>;
}

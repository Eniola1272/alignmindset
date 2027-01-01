import type { PDFDocumentProxy } from "pdfjs-dist";
import { get, set, entries, del, createStore } from "idb-keyval";
import { readState, type Book } from "./model";
import { pdfBucket, pdfId, pdfMaxBytes, pdfUrl, personalBookId, personalFormat, personalMime } from "./personal";
import { localId } from "./sync";
import { createSupabaseBrowserClient } from "@/lib/supabase";

const guestStore = createStore("align-reader", "editions");
const userStores = new Map<string, ReturnType<typeof createStore>>();

function stores(user?: string) {
  if (!user) return { store: guestStore, files: undefined };
  function scoped(kind: string) {
    const key = "align-reader-" + kind + "-" + user;
    if (!userStores.has(key)) userStores.set(key, createStore(key, kind));
    return userStores.get(key)!;
  }
  return {store: scoped("editions"), files: scoped("files")};
}

export async function localBooks(user?: string) {
  const {store} = stores(user);
  const data = await entries<string, Book>(store);
  return data.map(([, book]) => book);
}

export async function removeLocal(id: string, user?: string) {
  const {store, files} = stores(user);
  await del("blob:" + id, files);
  // Shelf metadata lives separately so listing books never reads file bytes.
  await del(id, store);
}

export async function openPdf(file: Blob | string) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url
  ).toString();
  const source = typeof file === "string" ? { url: file } : { data: await file.arrayBuffer() };
  const task = pdf.getDocument({ ...source, useSystemFonts: true });
  try {
    return await task.promise;
  } catch {
    await task.destroy();
    throw new Error("Could not open this PDF. Check that it is valid and not password protected.");
  }
}

export async function renderPage(doc: PDFDocumentProxy, number: number, width: number) {
  const page = await doc.getPage(number + 1);
  const unit = page.getViewport({ scale: 1 });
  const scale = Math.min(width / unit.width, 2400 / unit.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

export async function importBook(file: File, user?: string) {
  const {store, files} = stores(user);
  if (!file.size || file.size > pdfMaxBytes || !/\.(pdf|epub)$/i.test(file.name)) {
    throw new Error("Select a PDF or EPUB of up to 50 MB.");
  }
  if (/\.epub$/i.test(file.name)) {
    const {openEpub} = await import("./epub");
    const epub = await openEpub(file);
    try {
      const id = await personalBookId(file,"epub");
      const book:Book = {
        id,kind:"local",pages:epub.sections.length,cover:await epub.cover(),
        title:epub.title || file.name.slice(0,-5) || "Untitled",author:epub.author || "Personal EPUB"
      };
      await set("blob:"+id,file,files);
      await set(id,book,store);
      return book;
    } finally { await epub.close(); }
  }
  const doc = await openPdf(file);
  try {
    const id = await pdfId(file);
    const cover = (await renderPage(doc, 0, 360)).toDataURL("image/jpeg", 0.85);
    const metadata = await doc.getMetadata();
    const info = metadata.info as {Title?: string; Author?: string};
    const book: Book = {
      id, title: info.Title?.trim() || file.name.slice(0, -4), cover,
      author: info.Author?.trim() || "Personal PDF", kind: "local", pages: doc.numPages
    };
    await set("blob:" + id, file, files);
    await set(id, book, store);
    return book;
  } finally {
    await doc.destroy();
  }
}

export async function uploadBook(book: Book, user: string, guest = false) {
  const owner = guest ? undefined : user;
  const file = await get<Blob>("blob:" + book.id, stores(owner).files);
  if (!file || !book.cover) throw new Error("This book is missing. Add the original file again.");
  const id = await personalBookId(file,personalFormat(book.id));
  const url = pdfUrl(id, user);
  const headers = {"Content-Type":"application/json"};
  let cover = book.cover;
  if (cover.length > 150000) {
    const thumb = document.createElement("canvas");
    const image = new Image();
    image.src = cover;
    await image.decode();
    const scale = Math.min(240 / image.width, 360 / image.height);
    thumb.width = Math.max(1, Math.round(image.width * scale));
    thumb.height = Math.max(1, Math.round(image.height * scale));
    thumb.getContext("2d")!.drawImage(image, 0, 0, thumb.width, thumb.height);
    cover = thumb.toDataURL("image/jpeg", 0.75);
  }
  const prepare = await fetch(url, {
    method:"POST", headers, body:JSON.stringify({action:"prepare", book:{
      id, bytes:file.size, pages:book.pages, title:(book.title || "Untitled").slice(0,300),
      author:book.author.slice(0,200), cover
    }})
  });
  if (prepare.status === 413) throw new Error("Cloud storage is full. Remove a synced book and try again.");
  if (!prepare.ok) throw new Error("Cloud sync is unavailable. Try again from this device.");
  const prepared = await prepare.json();
  if (!prepared.ready) {
    if (!prepared.uploaded) {
      const client = createSupabaseBrowserClient();
      if (!client) throw new Error("Cloud storage is unavailable.");
      const {error} = await client.storage.from(pdfBucket).uploadToSignedUrl(
        prepared.path, prepared.token, file.slice(0, file.size, personalMime(id)), {cacheControl:"0"}
      );
      if (error) throw new Error("Upload interrupted. Retry sync from your shelf.");
    }
    const finish = await fetch(url, {method:"POST", headers, body:JSON.stringify({action:"finish"})});
    if (!finish.ok) throw new Error("Upload not confirmed. Retry sync from your shelf.");
  }
  // Never overwrite a reading position already saved from a different device.
  const position = readState(localId(book.id, owner));
  if (position.updated) {
    const save = {position, revision:crypto.randomUUID(), base:null};
    const result = await fetch("/library/positions", {method:"POST", headers,
      body:JSON.stringify({user, book:id, save})});
    if (!result.ok && result.status !== 409) throw new Error("Book uploaded. Retry to sync your position.");
  }
  if (!guest && book.id !== id) {
    await set(book.id, {...book, syncedId:id}, stores(user).store);
  }
  return id;
}

async function openPersonal(book:Book,file:Blob) {
  if (personalFormat(book.id)==="epub") {
    const {openEpub} = await import("./epub");
    const epub = await openEpub(file);
    return {book:{...book,pages:epub.sections.length},epub};
  }
  const doc = await openPdf(file);
  return {book:{...book,pages:doc.numPages},doc};
}

export async function loadBook(id: string, initial?: Book, user?: string) {
  if (initial?.kind === "cloud" && user) {
    const cached = await get<Blob>("blob:" + id, stores(user).files).catch(() => null);
    if (cached && await personalBookId(cached,personalFormat(id)) === id) {
      return openPersonal(initial,cached);
    }
    const response = await fetch(pdfUrl(id, user), {cache:"no-store"});
    if (!response.ok) throw new Error("This book is unavailable. Reopen your library and check your account.");
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Could not open your cloud copy. Reopen your library and try again.");
    }
    const {url} = await response.json();
    const download = await fetch(url, {cache:"no-store", referrerPolicy:"no-referrer"});
    if (!download.ok) throw new Error("Could not download this book. Please try again.");
    const file = await download.blob();
    if (await personalBookId(file,personalFormat(id)) !== id) throw new Error("This file does not match your book. Try adding it again.");
    return openPersonal(initial,file);
  }
  if (initial?.kind === "purchase") {
    const response = await fetch("/library/file", {cache: "no-store"});
    if (!response.ok) throw new Error("Reopen the reader link in your order email to restore access.");
    const {url} = await response.json();
    const doc = await openPdf(url);
    return { book: {...initial, pages: doc.numPages}, doc };
  }
  const {store, files} = stores(user);
  const book = await get<Book>(id, store);
  const file = await get<Blob>("blob:" + id, files);
  if (!file || !book) throw new Error("This book is not on this device. Add it again from your library.");
  return openPersonal(book,file);
}

import type { PDFDocumentProxy } from "pdfjs-dist";
import { get, set, entries, del, createStore } from "idb-keyval";
import type { Book } from "./model";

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

export async function importPdf(file: File, user?: string) {
  const {store, files} = stores(user);
  if (!file.size || file.size > 50 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) {
    throw new Error("Select a PDF of up to 50 MB.");
  }
  const doc = await openPdf(file);
  try {
    const id = "pdf-" + doc.fingerprints[0];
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

export async function loadPdf(id: string, purchase?: Book, user?: string) {
  if (purchase) {
    const response = await fetch("/library/file", {cache: "no-store"});
    if (!response.ok) throw new Error("Reopen the reader link in your order email to restore access.");
    const {url} = await response.json();
    const doc = await openPdf(url);
    return { book: {...purchase, pages: doc.numPages}, doc };
  }
  const {store, files} = stores(user);
  const book = await get<Book>(id, store);
  const file = await get<Blob>("blob:" + id, files);
  if (!file || !book) throw new Error("This PDF is not on this device. Add it again from your library.");
  return { book, doc: await openPdf(file) };
}

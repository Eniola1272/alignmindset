import type { Book } from "./model";

export const pdfBucket = "reader-pdfs";
export const pdfMaxBytes = 50 * 1024 * 1024;

export function importFormat(file: Pick<File,"name" | "type" | "size">) {
  if (!file.size || file.size > pdfMaxBytes) return null;
  // Some document providers return a title without the original extension.
  if (/\.pdf$/i.test(file.name)) return "pdf";
  if (/\.epub$/i.test(file.name)) return "epub";
  if (file.type === "application/pdf") return "pdf";
  if (file.type === "application/epub+zip") return "epub";
  return null;
}

export function mergeShelf(local: Book[], cloud: Book[], catalog: Book[]) {
  const synced = new Set(cloud.map(b => b.id));
  return [
    ...local.filter(b => !synced.has(b.syncedId ?? b.id)),
    ...cloud,
    ...catalog
  ];
}

export function personalId(id: unknown): id is string {
  return typeof id === "string" && /^(pdf|epub)-[a-f0-9]{64}$/.test(id);
}

export function personalFormat(id:string) {
  return id.startsWith("epub-") ? "epub" : "pdf";
}

export function personalMime(id:string) {
  return personalFormat(id) === "epub" ? "application/epub+zip" : "application/pdf";
}

export function validUpload(value: unknown) {
  const v = value as Book & {bytes: number};
  return !!v && personalId(v.id) && typeof v.title === "string" && v.title.trim().length > 0 &&
    v.title.length <= 300 && typeof v.author === "string" && v.author.trim().length > 0 &&
    v.author.length <= 200 && Number.isInteger(v.pages) && v.pages > 0 && v.pages <= 1000000 &&
    Number.isInteger(v.bytes) && v.bytes > 0 && v.bytes <= pdfMaxBytes &&
    typeof v.cover === "string" && v.cover.length <= 150000 &&
    /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(v.cover);
}

export function pdfUrl(id: string, user: string, cover = false) {
  return "/library/pdfs/" + id + "?user=" + encodeURIComponent(user) + (cover ? "&cover=1" : "");
}

export function cloudBook(row: {book_id: string; title: string; author: string; pages: number}, user: string): Book {
  return { id: row.book_id, kind: "cloud", title: row.title, author: row.author,
    pages: row.pages, cover: pdfUrl(row.book_id, user, true) };
}

export async function personalBookId(file: Blob, format: "pdf" | "epub") {
  const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return format+"-" + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

export function pdfId(file: Blob) {
  return personalBookId(file,"pdf");
}

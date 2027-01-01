export type Book = {
  id: string;
  title: string;
  author: string;
  artwork?: number;
  cover?: string;
  paragraphs?: string[];
  pages: number;
  kind: "essay" | "purchase" | "local" | "cloud" | "audio";
  syncedId?: string;
};

export type Anchor = { cfi: string; quote: string };
export type Place = { page: number; sentence: number; anchor?: Anchor };
export type RecordState = Place & {
  onShelf?: boolean;
  percent: number;
  updated: number;
  marks: Place[];
};

export const first: RecordState = { page: 0, sentence: 0, percent: 0, updated: 0, marks: [] };

export function progress(place: Place, pages: number, sentences: number) {
  const position = place.page + place.sentence / Math.max(1, sentences);
  return Math.min(99, Math.max(0, Math.floor(100 * position / Math.max(1, pages))));
}

export function samePlace(a: Place, b: Place) {
  return a.page === b.page && a.sentence === b.sentence;
}

export function readingVoice<T extends Pick<SpeechSynthesisVoice, "voiceURI" | "name" | "lang">>(
  voices: T[], preference: string
) {
  if (preference === "system") return null;
  return voices.find(v => v.voiceURI === preference)
    ?? voices.find(v => v.name === "Google US English" && v.lang.toLowerCase().replace("_", "-") === "en-us")
    ?? null;
}

export function sentences(text: string) {
  const parts = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter("en", { granularity: "sentence" }).segment(text), s => s.segment)
    : text.split(/(?<=[.!?])\s+/);
  // Small utterances keep long paragraphs manageable on mobile speech engines.
  return parts.flatMap(s => s.match(/.{1,200}(?:\s+|$)|\S+/gu) ?? [])
    .map(s => s.trim()).filter(Boolean);
}

export function validRecord(value: unknown): value is RecordState {
  const validPlace = (p: Place) => p && Number.isSafeInteger(p.page) && p.page >= 0 &&
    Number.isSafeInteger(p.sentence) && p.sentence >= 0 &&
    (p.anchor === undefined || (typeof p.anchor?.cfi === "string" && p.anchor.cfi.length <= 512 &&
      typeof p.anchor.quote === "string" && p.anchor.quote.length <= 32));
  const r = value as RecordState;
  return !!r && (r.onShelf === undefined || typeof r.onShelf === "boolean") &&
    validPlace(r) && Number.isInteger(r.percent) && r.percent >= 0 && r.percent <= 100 &&
    Number.isSafeInteger(r.updated) && r.updated >= 0 && Array.isArray(r.marks) &&
    r.marks.length <= 1000 && r.marks.every(validPlace);
}

export function readState(id: string): RecordState {
  try {
    const value = JSON.parse(localStorage.getItem("reader:v1:" + id) || "null");
    if (validRecord(value)) return value;
  } catch { /* Storage may be blocked by the browser. */ }
  return first;
}

import catalog from "./audiobooks.json";
import type { Place } from "./model";

export type Audiobook = (typeof catalog)[number] & {kind:"audio"};
export type Track = {title:string; duration:number; url:string};
export const audiobooks = catalog as Audiobook[];
export const audiobook = (id:string) => audiobooks.find(book => book.id === id);

export function runtime(seconds:number) {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? minutes + " min" : Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
}

export function clock(seconds:number) {
  const n = Math.floor(seconds);
  const pad = (v:number) => String(v).padStart(2,"0");
  return (n >= 3600 ? Math.floor(n/3600) + ":" : "") + pad(Math.floor(n/60)%60) + ":" + pad(n%60);
}

// Audiobook locators share the reader's revision and conflict protocol:
// page = track index, sentence = second within that track.
export function audioProgress(tracks:Track[], place:Place, total:number) {
  const prior = tracks.slice(0,place.page).reduce((sum,t) => sum + t.duration,0);
  return Math.min(99, Math.floor(100 * (prior + Math.min(place.sentence,tracks[place.page].duration)) / total));
}

export function findAudio(query:string, genre:string, length:string, sort:string) {
  const needle = query.trim().toLowerCase();
  const results = audiobooks.filter(b =>
    (!genre || b.genre === genre) &&
    (!length || (length === "short" ? b.duration < 7200 : length === "medium" ?
      b.duration >= 7200 && b.duration < 21600 : b.duration >= 21600)) &&
    [b.title,b.author,b.narrator].some(text => text.toLowerCase().includes(needle)));
  if (sort === "title") results.sort((a,b) => a.title.localeCompare(b.title));
  if (sort === "time") results.sort((a,b) => a.duration-b.duration);
  return results;
}

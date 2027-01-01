import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { audiobooks, audioProgress, clock, findAudio, runtime } from "../lib/reader/audio";
import { first, validRecord } from "../lib/reader/model";
import chapters from "../lib/reader/tracks.json";

test("curated editions have unique IDs, local covers, source credits and ordered audio manifests", () => {
  assert.ok(audiobooks.length >= 50 && audiobooks.length <= 100);
  assert.equal(new Set(audiobooks.map(b => b.id)).size,audiobooks.length);
  assert.equal(new Set(audiobooks.map(b => b.title)).size,audiobooks.length);
  assert.equal(Object.keys(chapters).length,audiobooks.length);
  for (const book of audiobooks) {
    assert.match(book.id,/^lv-\d+$/);
    assert.ok(book.author && book.narrator && book.title);
    assert.ok(existsSync("public"+book.cover));
    assert.equal(new URL(book.source).origin,"https://librivox.org");
    if (book.text) assert.match(book.text,/^https:\/\/www\.gutenberg\.org\/ebooks\/\d+$/);
    const tracks = chapters[book.id as keyof typeof chapters];
    assert.equal(book.pages,tracks.length);
    assert.equal(new Set(tracks.map(t=>t.url)).size,tracks.length);
    assert.equal(book.duration,tracks.reduce((sum,t)=>sum+t.duration,0));
    for (const t of tracks) {
      assert.ok(t.title && t.duration > 0);
      assert.match(t.url,/^https:\/\/archive\.org\/download\/.+\.mp3$/);
    }
  }
});

test("discovery combines title, author or narrator search with length and collection", () => {
  for (const q of ["  THINKETH ","James Allen","Mark Cawley"]) {
    assert.deepEqual(findAudio(q,"Personal growth","short","").map(b=>b.id),["lv-1968"]);
  }
  assert.equal(findAudio("Thinketh","Life stories","","").length,0);
  const sorted = findAudio("","","","time");
  assert.ok(sorted.every((b,i)=> !i || b.duration>=sorted[i-1].duration));
  assert.equal(["short","medium","long"].flatMap(length=>findAudio("","",length,"")).length,audiobooks.length);
});

test("audiobook progress is weighted by time, with completion reserved for the last ended event", () => {
  const tracks = [60,240].map(duration=>({title:"",url:"",duration}));
  assert.equal(audioProgress(tracks,{page:1,sentence:0},300),20);
  assert.equal(audioProgress(tracks,{page:1,sentence:90},300),50);
  assert.equal(audioProgress(tracks,{page:1,sentence:245},300),99);
  assert.ok(validRecord({...first,onShelf:true}));
  assert.ok(!validRecord({...first,onShelf:"false"}));
  assert.equal(clock(3601),"1:00:01");
  assert.equal(runtime(3601),"1h 0m");
});

import assert from "node:assert/strict";
import test from "node:test";
import { locate, openEpub } from "../lib/reader/epub";
import { first, validRecord } from "../lib/reader/model";
import { personalBookId, personalFormat, personalId, personalMime } from "../lib/reader/personal";
import { sampleEpub } from "./fixtures/epub";

test("EPUB metadata, spine order, fragment navigation and proportional progress", async ()=>{
  const file = await sampleEpub();
  const book = await openEpub(file);
  try {
    assert.equal(book.title,"The Quiet Practice");
    assert.equal(book.author,"Ada Williams");
    assert.deepEqual(book.sections.map(s=>s.title),["A small beginning","In good company"]);
    assert.deepEqual(book.toc[2],{page:1,title:"Your turn",fragment:"practice"});
    assert.equal(book.progress(0,0,2),0);
    assert.ok(book.progress(1,0,2)>book.progress(0,1,2));
    assert.ok(book.progress(1,1,2)<100);
  } finally { await book.close(); }
});

test("reject damaged and fixed-layout books before importing",async ()=>{
  await assert.rejects(openEpub(new Blob(["broken"])),/EPUB/);
  await assert.rejects(openEpub(await sampleEpub("pre-paginated")),/Fixed-layout/);
});

test("EPUBs have stable format-specific cloud keys and MIME types",async ()=>{
  const blob = new Blob(["example"]);
  const id = await personalBookId(blob,"epub");
  assert.ok(personalId(id));
  assert.equal(personalFormat(id),"epub");
  assert.equal(personalMime(id),"application/epub+zip");
  assert.notEqual(id,await personalBookId(blob,"pdf"));
  assert.ok(!personalId(id+".epub"));
});

test("restore using CFI, then quote, then bounded sentence number",()=>{
  const anchor = {cfi:"epubcfi(/6/2!/4/2/1:0)",quote:"A new start"};
  const anchors = [{cfi:"other",quote:"Introduction"},anchor];
  assert.equal(locate(anchors,{...first,anchor}),1);
  assert.equal(locate(anchors,{...first,anchor:{...anchor,cfi:"changed"}}),1);
  assert.equal(locate(anchors,{...first,sentence:8}),1);
  assert.ok(validRecord({...first,anchor}));
  assert.ok(!validRecord({...first,anchor:{...anchor,quote:"x".repeat(33)}}));
});

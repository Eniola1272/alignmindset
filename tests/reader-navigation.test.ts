import test from "node:test";
import assert from "node:assert/strict";
import { swipeTurn } from "../lib/reader/navigation";
import { importFormat, pdfMaxBytes } from "../lib/reader/personal";

test("only horizontal swipes turn pages; vertical movement is native scrolling", () => {
  assert.equal(swipeTurn(-100,12),1);
  assert.equal(swipeTurn(100,-12),-1);
  assert.equal(swipeTurn(20,10),null);
  assert.equal(swipeTurn(110,100),null);
  assert.equal(swipeTurn(0,150),null);
  assert.equal(swipeTurn(0,-150),null);
});

test("document imports handle Android filenames without extensions and generic file types", () => {
  assert.equal(importFormat({name:"Book",type:"application/pdf",size:42}),"pdf");
  assert.equal(importFormat({name:"Title",type:"application/epub+zip",size:42}),"epub");
  assert.equal(importFormat({name:"BOOK.PDF",type:"application/octet-stream",size:pdfMaxBytes}),"pdf");
  assert.equal(importFormat({name:"title.ePub",type:"",size:100}),"epub");
  assert.equal(importFormat({name:"photo.jpg",type:"image/jpeg",size:100}),null);
  for (const size of [0,pdfMaxBytes+1]) assert.equal(importFormat({name:"file.pdf",type:"",size}),null);
});

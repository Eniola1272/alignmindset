import test from "node:test";
import assert from "node:assert/strict";
import { pageEdges, swipeTurn } from "../lib/reader/navigation";
import { importFormat, pdfMaxBytes } from "../lib/reader/personal";

const edge = (scrollTop:number, scrollHeight=1400) =>
  pageEdges({scrollTop, scrollHeight, clientHeight:600});

test("swipes turn in both modes, without interpreting taps or diagonals as turns", () => {
  for (const mode of ["scroll","book"] as const) {
    assert.equal(swipeTurn(-100,12,edge(400),mode),1);
    assert.equal(swipeTurn(100,-12,edge(400),mode),-1);
    assert.equal(swipeTurn(20,10,edge(0),mode),null);
    assert.equal(swipeTurn(110,100,edge(0),mode),null);
  }
});

test("vertical page turns only start at the matching edge in Scroll mode", () => {
  assert.equal(swipeTurn(0,-150,edge(799.5),"scroll"),1);
  assert.equal(swipeTurn(0,150,edge(0),"scroll"),-1);
  assert.equal(swipeTurn(0,-150,edge(500),"scroll"),null);
  assert.equal(swipeTurn(0,150,edge(800),"scroll"),null);
  assert.equal(swipeTurn(0,-150,edge(800),"book"),null);
  assert.equal(swipeTurn(0,150,edge(0),"book"),null);
  assert.equal(swipeTurn(0,150,edge(0,600),"scroll"),-1);
  assert.equal(swipeTurn(0,-150,edge(0,600),"scroll"),1);
});

test("document imports handle Android filenames without extensions and generic file types", () => {
  assert.equal(importFormat({name:"Book",type:"application/pdf",size:42}),"pdf");
  assert.equal(importFormat({name:"Title",type:"application/epub+zip",size:42}),"epub");
  assert.equal(importFormat({name:"BOOK.PDF",type:"application/octet-stream",size:pdfMaxBytes}),"pdf");
  assert.equal(importFormat({name:"title.ePub",type:"",size:100}),"epub");
  assert.equal(importFormat({name:"photo.jpg",type:"image/jpeg",size:100}),null);
  for (const size of [0,pdfMaxBytes+1]) assert.equal(importFormat({name:"file.pdf",type:"",size}),null);
});

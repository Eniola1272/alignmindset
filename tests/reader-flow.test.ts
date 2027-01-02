import test from "node:test";
import assert from "node:assert/strict";
import { cleanText, pageSource, pauseAfter, reflow } from "../lib/reader/flow";

test("PDF reading text joins line wraps, fixes punctuation and drops matching page numbers",()=>{
  const lines = ["An extraor-", "dinary day , with a", "quiet end .", "Don ' t rush !", "Page 5"];
  assert.deepEqual(reflow(lines.map(str=>({str,hasEOL:true})),4),
    ["An extraordinary day, with a quiet end.", "Don't rush!"]);
  assert.deepEqual(reflow([{str:"1"}],0),["1"]);
  assert.deepEqual(reflow([],1),[]);
  assert.equal(cleanText("Wait ,  is that 3.14 ?"),"Wait, is that 3.14?");
});

test("narration pauses for punctuation, not chunk boundaries, and respects playback speed",()=>{
  assert.equal(pauseAfter("unfinished",false,1),0);
  assert.ok(pauseAfter("Wait,",false,1)>0);
  assert.ok(pauseAfter('Really?"',false,1)>pauseAfter("Yes.",false,1));
  assert.ok(pauseAfter("End.",true,1)>pauseAfter("End.",false,1));
  assert.equal(pauseAfter("End.",true,2),pauseAfter("End.",true,1)/2);
});

test("the viewport and narrator share one page read",async()=>{
  const source = pageSource({id:"test",title:"Test",author:"",pages:1,kind:"essay",paragraphs:["Read this. Then that."]});
  assert.equal(source(0),source(0));
  assert.deepEqual((await source(0)).groups,[["Read this.","Then that."]]);
});

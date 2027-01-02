import test from "node:test";
import assert from "node:assert/strict";
import { first, type Book } from "../lib/reader/model";
import { cloudBook, mergeShelf, pdfId, pdfMaxBytes, personalId, validUpload } from "../lib/reader/personal";
import { resume } from "../lib/reader/sync";

const id = "pdf-" + "b".repeat(64);
const book = cloudBook({ book_id:id, title:"Sample", author:"Author", pages:3 }, "alice");

test("personal IDs are stable across filenames and distinct for different content", async () => {
  const a = await pdfId(new File(["test"], "one.pdf"));
  assert.ok(personalId(a));
  assert.equal(a, await pdfId(new File(["test"], "two.pdf")));
  assert.notEqual(a, await pdfId(new Blob(["other"])));
  assert.equal(personalId("../" + id), false);
  assert.equal(personalId("ask-for-help"), false);
});

test("upload metadata requires bounded PDF size, JPEG thumbnail and valid page count", () => {
  const upload = {...book, bytes:pdfMaxBytes, cover:"data:image/jpeg;base64,/9j/AA=="};
  assert.ok(validUpload(upload));
  for (const changes of [{bytes:0}, {bytes:pdfMaxBytes+1}, {pages:-1}, {title:" "},
    {cover:"https://example.org/"}, {id:"../file"}]) {
    assert.equal(validUpload({...upload,...changes}), false);
  }
});

test("synced copies replace legacy and duplicate local entries without hiding unrelated PDFs", () => {
  const legacy: Book = {...book, kind:"local", id:"pdf-legacy", syncedId:id};
  const other: Book = {...book, kind:"local", id:"pdf-local"};
  assert.deepEqual(mergeShelf([legacy,{...book,kind:"local"},other],[book],[]), [other,book]);
  assert.deepEqual(mergeShelf([legacy],[],[]), [legacy]);
});

test("only a cloud PDF on this reader's shelf resumes from remote progress", () => {
  const position = {...first, page:1, percent:33, updated:1, marks:[{page:1,sentence:0}]};
  const profile = { id:"alice", email:"alice@example.test", ownsPurchase:false,
    identity:{name:"", photo:null, initials:"A"},
    positions:{[id]:{position,revision:crypto.randomUUID()}}, pdfs:[book] };
  assert.deepEqual(resume(id,profile),position);
  assert.deepEqual(resume(id,{...profile,pdfs:[]}),first);
  assert.deepEqual(resume(id,null),first);
});

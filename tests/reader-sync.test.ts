import test from "node:test";
import assert from "node:assert/strict";
import { first, validRecord } from "../lib/reader/model";
import { reconcile, validSave } from "../lib/reader/positions";
import { localId, positionWriter, resume } from "../lib/reader/sync";

const position = {...first, sentence: 3, percent: 25, updated: 123, marks: [{page: 0, sentence: 3}]};
const old = { position, revision: crypto.randomUUID() };
const save = { position, revision: crypto.randomUUID(), base: old.revision };

test("position and bookmark data must use valid locators and revision IDs", () => {
  assert.ok(validSave(save));
  assert.ok(validSave({...save, base: null}));
  assert.ok(!validSave({...save, base: save.revision}));
  assert.ok(!validSave({...save, revision: "not-a-uuid"}));
  for (const bad of [null, {}, {sentence: -1}, {page: 2.5}, {percent: 101}, {marks: [null]}]) {
    assert.equal(validRecord(bad && Object.keys(bad).length ? {...position, ...bad} : bad), false);
  }
});

test("different readers do not share progress keys with guests or each other", () => {
  assert.equal(localId("abc"), "abc");
  assert.notEqual(localId("abc", "one"), localId("abc"));
  assert.notEqual(localId("abc", "one"), localId("abc", "two"));
});

test("a stale device cannot overwrite another revision, and replay is idempotent", () => {
  assert.equal(reconcile(null, old), "remote");
  assert.equal(reconcile(save, old), "upload");
  assert.equal(reconcile(save, save), "remote");
  assert.equal(reconcile(save, {...old, revision: crypto.randomUUID()}), "conflict");
  assert.equal(reconcile({...save, base: null}, old), "conflict");
  assert.equal(reconcile({...save, base: null}, null), "upload");
});

test("unsent saves survive reload and only rebase on an explicit local choice", async t => {
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {configurable: true, value: {
    setItem: (k: string, v: string) => store.set(k, v),
    getItem: (k: string) => store.get(k) ?? null,
    removeItem: (k: string) => store.delete(k)
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const profile = {id: "one", email: "reader@example.test", positions: {book: old}, ownsPurchase: false,
    identity: {name:"", photo:null, initials:"R"}};
  const states: string[] = [];
  let online = false;
  let lastBase;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    lastBase = JSON.parse(String(init.body)).save.base;
    if (!online) throw new Error("Offline");
    return new Response(null, {status: 204});
  });
  const writer = positionWriter("book", profile, state => states.push(state));
  const next = {...position, sentence: 5};
  writer.save(next);
  await writer.flush();
  assert.equal(states.at(-1), "offline");
  assert.deepEqual(resume("book", profile), next);
  assert.deepEqual(resume("book", {...profile, id: "two", positions: {}}), first);
  online = true;
  const retry = positionWriter("book", {...profile, positions: {book: save}}, s => states.push(s));
  retry.start();
  assert.equal(states.at(-1), "conflict");
  assert.equal(lastBase, old.revision);
  retry.chooseLocal();
  await Promise.resolve();
  assert.equal(lastBase, save.revision);
  assert.equal(states.at(-1), "saved");
  assert.equal(store.size, 0);
});

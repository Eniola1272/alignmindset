import { first, readState, type RecordState } from "./model";
import { reconcile, validSave, type Pending, type ReaderProfile, type Saved } from "./positions";

export function localId(id: string, user?: string) {
  return user ? user + ":" + id : id;
}

function queueKey(id: string, user: string) {
  return "reader:queue:" + localId(id, user);
}

function queued(id: string, user: string): Pending | null {
  try {
    const value = JSON.parse(localStorage.getItem(queueKey(id, user)) || "null");
    return validSave(value) ? value : null;
  } catch { return null; }
}

export function resume(id: string, profile: ReaderProfile | null) {
  if (!profile || (/^(pdf|epub)-/.test(id) && !profile.pdfs?.some(b => b.id === id))) {
    return readState(localId(id, profile?.id));
  }
  const remote = profile.positions?.[id];
  const pending = queued(id, profile.id);
  if (pending) return pending.position;
  if (remote) return remote.position;
  return profile.positions ? first : readState(localId(id, profile.id));
}

export function importableProgress(titles: string[], profile: ReaderProfile) {
  if (!profile.positions) return [];
  return titles.filter(id => {
    const guest = readState(id);
    const account = resume(id, profile);
    return (guest.updated || guest.onShelf) && !account.updated && account.onShelf === undefined;
  });
}

export function clearPosition(id: string, user?: string) {
  localStorage.removeItem("reader:v1:" + localId(id, user));
  if (user) localStorage.removeItem(queueKey(id, user));
}

export type SyncState = "saved" | "pending" | "offline" | "conflict";

// Keep one ordered writer per open title. Changes made during a request are
// rebased only after that request succeeds, never after another device writes.
export function positionWriter(id: string, profile: ReaderProfile, report: (state: SyncState) => void) {
  const user = profile.id;
  const key = queueKey(id, user);
  let remote: Saved | null = profile.positions?.[id] ?? null;
  let pending = queued(id, user);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let conflict = false;

  function persist() {
    if (pending) localStorage.setItem(key, JSON.stringify(pending));
    else localStorage.removeItem(key);
  }

  function save(position: RecordState) {
    pending = { position, revision: crypto.randomUUID(), base: pending ? pending.base : remote?.revision ?? null };
    persist();
    if (conflict) return;
    report("pending");
    if (!timer) timer = setTimeout(flush, 1500);
  }

  async function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!pending || busy || conflict) return;
    busy = true;
    const sent = pending;
    try {
      const response = await fetch("/library/positions", {
        method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
        body: JSON.stringify({ user, book: id, save: sent })
      });
      if (response.status === 409) {
        remote = await response.json();
        conflict = true;
        report("conflict");
        return;
      }
      if (!response.ok) throw new Error();
      remote = sent;
      const stored = queued(id, user);
      if (stored?.revision !== pending.revision) {
        // A different tab owns the newer queued edit.
        report("offline");
        return;
      }
      pending = sent.revision === pending.revision ? null : {...pending, base: sent.revision};
      persist();
      report(pending ? "pending" : "saved");
      if (pending && !timer) timer = setTimeout(flush, 0);
    } catch { report("offline"); }
    finally { busy = false; }
  }

  function start() {
    if (!pending) {
      if (!profile.positions) report("offline");
      return;
    }
    const action = reconcile(pending, remote);
    if (action === "remote") {
      pending = null;
      persist();
    } else if (action === "conflict" && profile.positions) {
      conflict = true;
      report("conflict");
    } else void flush();
  }

  function chooseLocal() {
    if (!pending) return;
    conflict = false;
    pending.base = remote?.revision ?? null;
    persist();
    report("pending");
    void flush();
  }

  function chooseRemote() {
    pending = null;
    persist();
    window.location.reload();
  }

  return { start, save, flush, chooseLocal, chooseRemote, remote: () => remote };
}

import { validRecord, type Book, type RecordState } from "./model";
import type { ReaderIdentity } from "./identity";

export type Saved = { position: RecordState; revision: string };
export type Pending = Saved & { base: string | null };
export type Positions = Record<string, Saved>;
export type ReaderProfile = {
  id: string;
  email: string;
  identity: ReaderIdentity;
  positions: Positions | null;
  ownsPurchase: boolean;
  pdfs?: Book[] | null;
};

export function validSave(value: unknown): value is Pending {
  const v = value as Pending;
  const uuid = (id: unknown) => typeof id === "string" &&
    /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
  return !!v && validRecord(v.position) && uuid(v.revision) && (v.base === null || uuid(v.base)) &&
    v.revision !== v.base;
}

export function reconcile(local: Pending | null, remote: Saved | null) {
  if (!local || local.revision === remote?.revision) return "remote";
  if (local.base === (remote?.revision ?? null)) return "upload";
  return "conflict";
}

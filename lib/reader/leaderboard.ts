export type Standing = {alias:string; minutes:number; place:number; mine:boolean};
export type WeeklyBoard = {week:string; alias:string | null; count:number; entries:Standing[]};

export function validAlias(value:unknown): value is string {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{2,23}$/.test(value);
}

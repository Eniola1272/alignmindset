export type Turn = -1 | 1;
export type ReadingMode = "scroll" | "book";
export function swipeTurn(dx:number, dy:number): Turn | null {
  if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy)*1.5) return dx < 0 ? 1 : -1;
  return null;
}

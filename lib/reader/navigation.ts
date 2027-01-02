export type Turn = -1 | 1;
export type ReadingMode = "scroll" | "book";
export type Edges = {top:boolean; bottom:boolean};

export function pageEdges(area: Pick<HTMLElement, "scrollTop" | "clientHeight" | "scrollHeight">): Edges {
  return {top:area.scrollTop <= 2, bottom:area.scrollHeight - area.clientHeight - area.scrollTop <= 2};
}

// Vertical turns must start at the edge. A flick through a long page must not skip its last lines.
export function swipeTurn(dx:number, dy:number, edges:Edges, mode:ReadingMode): Turn | null {
  if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy)*1.5) return dx < 0 ? 1 : -1;
  if (mode !== "scroll" || Math.abs(dy) < 64 || Math.abs(dy) <= Math.abs(dx)*1.5) return null;
  if (dy < 0 && edges.bottom) return 1;
  if (dy > 0 && edges.top) return -1;
  return null;
}

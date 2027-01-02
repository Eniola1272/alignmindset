"use client";

import { useRef, type KeyboardEvent, type TouchEvent, type WheelEvent } from "react";
import { pageEdges, swipeTurn, type Edges, type ReadingMode, type Turn } from "@/lib/reader/navigation";

function blocked(target: EventTarget) {
  return (target instanceof Element && !!target.closest("a,button,input,select")) ||
    (window.visualViewport?.scale ?? 1) > 1.01 || !!window.getSelection()?.toString();
}

export function usePageTurns(page:number, mode:ReadingMode, turn:(direction:Turn, fromEdge:boolean)=>void) {
  const start = useRef<{x:number;y:number;edges:Edges;page:number} | null>(null);
  const wheel = useRef({last:0, locked:false, delta:0});

  return {
    onTouchStart(e:TouchEvent<HTMLDivElement>) {
      const point = e.touches[0];
      start.current = e.touches.length === 1 && !blocked(e.target)
        ? {x:point.clientX, y:point.clientY, edges:pageEdges(e.currentTarget), page} : null;
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(e:TouchEvent<HTMLDivElement>) {
      const origin = start.current;
      start.current = null;
      if (!origin || origin.page !== page || e.touches.length || blocked(e.target)) return;
      const point = e.changedTouches[0];
      const dx = point.clientX-origin.x, dy = point.clientY-origin.y;
      const direction = swipeTurn(dx, dy, origin.edges, mode);
      if (direction) turn(direction, Math.abs(dy)>Math.abs(dx));
    },
    onWheel(e:WheelEvent<HTMLDivElement>) {
      if (mode !== "scroll" || e.ctrlKey || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY) || blocked(e.target)) return;
      const state = wheel.current;
      // Lock the rest of a trackpad gesture, including inertia after a page turn.
      if (e.timeStamp-state.last > 200 || Math.sign(e.deltaY)!==Math.sign(state.delta)) {
        state.delta = 0;
        state.locked = false;
      }
      state.last = e.timeStamp;
      state.delta += e.deltaY * (e.deltaMode ? 40 : 1);
      const edges = pageEdges(e.currentTarget);
      if (!(e.deltaY > 0 ? edges.bottom : edges.top)) state.locked = true;
      if (!state.locked && Math.abs(state.delta) >= 40) {
        state.locked = true;
        turn(e.deltaY > 0 ? 1 : -1, true);
      }
    },
    onKeyDown(e:KeyboardEvent<HTMLDivElement>) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || blocked(e.target)) return;
      const {top,bottom} = pageEdges(e.currentTarget);
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turn(e.key === "ArrowLeft" ? -1 : 1, false);
      } else if (mode === "scroll" && ((e.key === "PageDown" && bottom) || (e.key === "PageUp" && top))) {
        e.preventDefault();
        turn(e.key === "PageUp" ? -1 : 1, true);
      }
    }
  };
}

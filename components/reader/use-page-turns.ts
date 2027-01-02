"use client";

import { useRef, type KeyboardEvent, type TouchEvent } from "react";
import { swipeTurn, type Turn } from "@/lib/reader/navigation";

function blocked(target: EventTarget) {
  return (target instanceof Element && !!target.closest("a,button,input,select")) ||
    (window.visualViewport?.scale ?? 1) > 1.01 || !!window.getSelection()?.toString();
}

export function usePageTurns(page:number, turn:(direction:Turn)=>void) {
  const start = useRef<{x:number;y:number;page:number} | null>(null);

  return {
    onTouchStart(e:TouchEvent<HTMLDivElement>) {
      const point = e.touches[0];
      start.current = e.touches.length === 1 && !blocked(e.target)
        ? {x:point.clientX, y:point.clientY, page} : null;
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(e:TouchEvent<HTMLDivElement>) {
      const origin = start.current;
      start.current = null;
      if (!origin || origin.page !== page || e.touches.length || blocked(e.target)) return;
      const point = e.changedTouches[0];
      const dx = point.clientX-origin.x, dy = point.clientY-origin.y;
      const direction = swipeTurn(dx, dy);
      if (direction) turn(direction);
    },
    onKeyDown(e:KeyboardEvent<HTMLDivElement>) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || blocked(e.target)) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turn(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
  };
}

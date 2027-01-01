"use client";

import { useEffect, useRef, useState } from "react";
import { activeMode, addLocal, historyKey, readHistory, type Sample } from "@/lib/reader/activity";

type Input = {
  book: string;
  user?: string;
  cloud: boolean;
  page: number;
  playing: boolean;
  blocked: boolean;
  finished: boolean;
};

export function useActivity({book, user, cloud, page, playing, blocked, finished}: Input) {
  const [failed, setFailed] = useState(false);
  const speaking = useRef(false);
  const input = useRef({page, playing, blocked, finished});
  const touch = useRef(-Infinity);

  useEffect(() => {
    // A pause is not a new silent reading session. Wait for another interaction.
    if (input.current.playing && !playing) touch.current = -Infinity;
    input.current = {page, playing, blocked, finished};
  }, [page, playing, blocked, finished]);

  useEffect(() => {
    let pending: Sample[] = [];
    let live = true;
    let previous = performance.now();
    touch.current = -Infinity;

    async function flush() {
      const now = Math.floor(Date.now() / 1000);
      const recent = pending.filter(s => s.second >= now - 90);
      if (live && pending.length !== recent.length) setFailed(true);
      pending = [];
      if (!recent.length) return;
      try {
        if (cloud) {
          const response = await fetch("/library/activity/log", {
            method: "POST", keepalive: true, headers: {"Content-Type": "application/json"},
            body: JSON.stringify({user, book, samples: recent})
          });
          if (!response.ok) throw new Error();
        } else {
          const write = () => {
            const history = readHistory(user);
            addLocal(history, book, recent);
            localStorage.setItem(historyKey(user), JSON.stringify(history));
          };
          if (navigator.locks) await navigator.locks.request(historyKey(user), write);
          else write();
        }
        if (live) setFailed(false);
      } catch {
        if (live) {
          pending = [...recent, ...pending].sort((a, b) => a.second - b.second).slice(-90);
          setFailed(true);
        }
      }
    }

    function tick() {
      const current = performance.now();
      const elapsed = current - previous;
      previous = current;
      const state = input.current;
      const mode = activeMode({
        visible: document.visibilityState === "visible" && document.hasFocus(),
        playing: state.playing,
        speaking: speaking.current && (book.startsWith("lv-") || !window.speechSynthesis?.paused),
        idleMs: current - touch.current,
        blocked: state.blocked || state.finished
      });
      // Don't backfill time after a suspended tab or a sleeping phone wakes.
      if (!mode || elapsed > 1800 || elapsed < 650) return;
      const second = Math.floor(Date.now() / 1000);
      if (second > (pending.at(-1)?.second ?? 0)) pending.push({second, page: state.page, mode});
    }

    const active = (event: Event) => {
      if (!(event.target instanceof Element) || !event.isTrusted) return;
      if (event.target.closest("a")) {
        touch.current = -Infinity;
        void flush();
      } else if (!input.current.blocked && event.target.closest("[data-reading-area]")) {
        touch.current = performance.now();
      }
    };
    const changed = () => {
      previous = performance.now();
      if (document.hidden || !document.hasFocus()) {
        touch.current = -Infinity;
        void flush();
      }
    };
    const interactions = ["pointerdown", "keydown", "wheel", "touchmove"];
    for (const event of interactions) window.addEventListener(event, active, {passive:true});
    window.addEventListener("focus", changed);
    window.addEventListener("blur", changed);
    document.addEventListener("visibilitychange", changed);
    window.addEventListener("online", flush);
    window.addEventListener("pagehide", flush);
    const sampleTimer = setInterval(tick, 1000);
    const saveTimer = setInterval(flush, cloud ? 15000 : 5000);
    return () => {
      live = false;
      clearInterval(sampleTimer);
      clearInterval(saveTimer);
      for (const event of interactions) window.removeEventListener(event, active);
      window.removeEventListener("focus", changed);
      window.removeEventListener("blur", changed);
      document.removeEventListener("visibilitychange", changed);
      window.removeEventListener("online", flush);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [user, book, cloud]);
  return {speaking, failed};
}

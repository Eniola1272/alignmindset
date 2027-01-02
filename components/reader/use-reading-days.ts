"use client";

import { useEffect, useState } from "react";
import { dayKey, readHistory, type Day } from "@/lib/reader/activity";

export function duration(seconds: number) {
  if (seconds < 60) return seconds + "s";
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
  return minutes + "m" + (seconds % 60 ? " " + seconds % 60 + "s" : "");
}

export function useReadingDays(user?: string, device = !user) {
  const [days, setDays] = useState<Day[] | null>(null);
  const [today, setToday] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    setDays(null);
    setFailed(false);
    async function refresh() {
      try {
        let rows: Day[];
        if (device) rows = Object.values(readHistory(user).days);
        else {
          const response = await fetch("/library/activity/log?user=" + user, {cache:"no-store"});
          if (!response.ok) throw new Error();
          rows = await response.json();
        }
        if (live) {
          setDays(rows);
          setToday(dayKey(Date.now()));
          setFailed(false);
        }
      } catch { if (live) setFailed(true); }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      clearInterval(timer);
    };
  }, [device, user, retry]);

  return {days, today, failed, retry: () => setRetry(value => value+1)};
}

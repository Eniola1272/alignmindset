export type Mode = "reading" | "listening";
export type Sample = { second: number; page: number; mode: Mode };
export type Day = { day: string; reading: number; listening: number; pages: number };
export const dailyMinimum = 60;
export const pageMinimum = 10;

// Readerboard uses a common day boundary even when the reader travels.
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Lagos" });
export function dayKey(time: number) {
  return calendar.format(time);
}

export function shiftDay(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
}

export function blankDay(day: string): Day {
  return { day, reading: 0, listening: 0, pages: 0 };
}

export function summary(days: Day[], today: string) {
  const qualified = new Set(days.filter(d => d.reading + d.listening >= dailyMinimum).map(d => d.day));
  let streak = 0;
  let cursor = qualified.has(today) ? today : shiftDay(today, -1);
  while (qualified.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous = "";
  for (const day of [...qualified].sort()) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const pages = days.reduce((sum, d) => sum + d.pages, 0);
  return { streak, longest, pages, points: pages + 5 * qualified.size };
}

export function activeMode(input: {
  visible: boolean; playing: boolean; speaking: boolean; idleMs: number; blocked: boolean;
}): Mode | null {
  if (!input.visible || input.blocked) return null;
  if (input.playing) return input.speaking ? "listening" : null;
  return input.idleMs < 60000 ? "reading" : null;
}

export function validBatch(samples: unknown, pageCount: number): samples is Sample[] {
  return Array.isArray(samples) && samples.length > 0 && samples.length <= 90 &&
    samples.every((s, i) => s && Number.isSafeInteger(s.second) && s.second > 0 &&
      (!i || samples[i - 1].second < s.second) &&
      Number.isSafeInteger(s.page) && s.page >= 0 && s.page < pageCount &&
      (s.mode === "reading" || s.mode === "listening"));
}

// Local-only totals contain page counters, never filenames, text or audio.
export type LocalHistory = {
  days: Record<string, Day>;
  dwell: Record<string, number>;
  last: number;
};

export function addLocal(history: LocalHistory, book: string, samples: Sample[]) {
  for (const sample of samples) {
    if (sample.second <= history.last) continue;
    const day = dayKey(sample.second * 1000);
    const row = history.days[day] ??= blankDay(day);
    row[sample.mode]++;
    const key = book + ":" + sample.page;
    const duration = history.dwell[key] = (history.dwell[key] || 0) + 1;
    if (duration === pageMinimum) row.pages++;
    history.last = sample.second;
  }
}

export function historyKey(user?: string) {
  return "reader:activity:v1:" + (user || "guest");
}

export function readHistory(user?: string): LocalHistory {
  const raw = localStorage.getItem(historyKey(user));
  return raw ? JSON.parse(raw) : { days: {}, dwell: {}, last: 0 };
}

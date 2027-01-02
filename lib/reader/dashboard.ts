import { dailyMinimum, shiftDay, summary, type Day } from "./activity";

export type ReaderSettings = { display_name: string; daily_minutes: number };
export const defaults: ReaderSettings = {display_name:"", daily_minutes:15};
export const guestSettingsKey = "reader:dashboard:guest:v1";

export function guestSettings(): ReaderSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(guestSettingsKey) || "null");
    if (validSettings(saved)) return saved;
  } catch { /* Browser storage may be unavailable. */ }
  return defaults;
}

export function validSettings(input: unknown): input is ReaderSettings {
  const settings = input as ReaderSettings;
  return typeof settings?.display_name === "string" && settings.display_name.length <= 40 &&
    Number.isInteger(settings.daily_minutes) && settings.daily_minutes >= 1 && settings.daily_minutes <= 240;
}

export function monthStart(day: string, offset = 0) {
  const date = new Date(day);
  date.setUTCMonth(date.getUTCMonth() + offset, 1);
  return date.toISOString().slice(0, 10);
}

export function monthGrid(day: string) {
  const start = monthStart(day);
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const count = new Date(shiftDay(monthStart(start, 1), -1)).getUTCDate();
  return Array.from({length:offset + count}, (_, i) => i < offset ? null : shiftDay(start, i - offset));
}

export function dashboard(days: Day[], today: string, minutes: number) {
  const stats = summary(days, today);
  const current = days.find(row => row.day === today);
  const seconds = current ? current.reading + current.listening : 0;
  const total = days.reduce((sum, row) => sum + row.reading + row.listening, 0);
  const listened = days.reduce((sum, row) => sum + row.listening, 0);
  const milestones = [
    {name:"First minute", value:total, target:dailyMinimum, unit:"sec"},
    {name:"Page turner", value:stats.pages, target:10, unit:"pages"},
    {name:"All ears", value:Math.floor(listened / 60), target:30, unit:"min listening"},
    {name:"Weekly rhythm", value:stats.longest, target:7, unit:"days in a row"},
    {name:"Five hours", value:Math.floor(total / 60), target:300, unit:"min"}
  ];
  return {...stats, seconds, remaining:Math.max(0, minutes * 60 - seconds), milestones};
}

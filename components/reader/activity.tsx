"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Flame, Headphones, Layers, Trophy } from "lucide-react";
import { blankDay, dailyMinimum, dayKey, pageMinimum, readHistory, shiftDay, summary, type Day } from "@/lib/reader/activity";
import s from "./activity.module.css";

function duration(seconds: number) {
  if (seconds < 60) return seconds + "s";
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
  return minutes + "m" + (seconds % 60 ? " " + seconds % 60 + "s" : "");
}

function label(day: string, format: Intl.DateTimeFormatOptions) {
  return new Date(day).toLocaleDateString("en-GB", {timeZone:"UTC", ...format});
}

const full = {day:"numeric", month:"short"} as const;

export function Activity({user}: {user?: string}) {
  const [device, setDevice] = useState(!user);
  const [days, setDays] = useState<Day[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [period, setPeriod] = useState(7);
  const [today, setToday] = useState("");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    let live = true;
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

  const stats = days && today ? summary(days, today) : null;
  const series = today ? Array.from({length:period}, (_, i) => {
    const day = shiftDay(today, i - period + 1);
    return days?.find(row => row.day === day) ?? blankDay(day);
  }) : [];
  const focus = series.find(row => row.day === selected) ?? series.at(-1);
  const sum = (key: "reading" | "listening" | "pages") => series.reduce((a, b) => a + b[key], 0);
  const max = Math.max(60, ...series.map(d => d.reading + d.listening));

  return <div className={s.activity}>
    <div className={s.top}>
      <div>
        <strong>Readerboard</strong>
        <h1>Reading activity</h1>
      </div>
      {user ? <div className={s.switcher}>
        {["Align titles", "Personal PDFs"].map((text, i) =>
          <button key={text} aria-pressed={device === !!i} onClick={() => {
            if (device === !!i) return;
            setDays(null); setFailed(false); setDevice(!!i); setSelected("");
          }}>{text}</button>)}
      </div> : <span>Guest · This browser</span>}
    </div>
    {failed ? <p role="alert">Activity is unavailable. <button className={s.retry} onClick={() => setRetry(retry+1)}>Try again</button></p>
    : !days || !focus || !stats ? <p role="status">Loading activity...</p>
    : <>
      <div className={s.layout}>
        <section>
          <div className={s.top}>
            <h2>{label(series[0].day, full)} &ndash; {label(today, full)}</h2>
            <div className={s.switcher}>
              {[7, 30].map(n => <button key={n} aria-pressed={period===n} onClick={() => {
                setPeriod(n); setSelected("");
              }}>{n} days</button>)}
            </div>
          </div>
          <div className={s.metrics}>
            <div><BookOpen/>Reading<b>{duration(sum("reading"))}</b></div>
            <div><Headphones/>Listening<b>{duration(sum("listening"))}</b></div>
            <div><Layers/>New pages<b>{sum("pages")}</b></div>
          </div>
          <div className={s.chart} data-period={period} role="group" aria-label="Daily activity">
            {series.map((d,i) => {
              const description = label(d.day, full) + ": " + duration(d.reading) + " reading, " +
                duration(d.listening) + " listening";
              return <button key={d.day} title={description} aria-label={description}
                aria-pressed={focus.day === d.day} onClick={() => setSelected(d.day)}>
                <span className={s.track}>
                  <i style={{height:100*d.listening/max+"%"}}/>
                  <i style={{height:100*d.reading/max+"%"}}/>
                </span>
                <span>{period === 7 ? label(d.day, {weekday:"short"}) :
                  i % 7 === 0 ? Number(d.day.slice(-2)) : ""}</span>
              </button>;
            })}
          </div>
          <div className={s.detail} aria-live="polite">
            <b>{focus.day === today ? "Today" : label(focus.day,full)}</b>
            <span>{duration(focus.reading)} reading</span>
            <span>{duration(focus.listening)} listening</span>
          </div>
        </section>
        <aside>
          <h2>All time</h2>
          <div className={s.score}><Trophy size={21}/>{stats.points.toLocaleString()} {stats.points === 1 ? "point" : "points"}</div>
          <dl>
            <div><dt><Flame size={16}/>Current streak</dt><dd>{stats.streak} {stats.streak===1?"day":"days"}</dd></div>
            <div><dt>Longest streak</dt><dd>{stats.longest} {stats.longest===1?"day":"days"}</dd></div>
            <div><dt>Unique pages</dt><dd>{stats.pages}</dd></div>
          </dl>
          <details>
            <summary>How points work</summary>
            <p>Earn 1 point per new page after {pageMinimum} active seconds. Each essay counts as one page. Read or listen for {dailyMinimum} seconds in a day to earn 5 more points and extend your streak.</p>
            <p>Days reset at midnight in Lagos. Rereading adds time, not extra page points.</p>
          </details>
        </aside>
      </div>
      <div className={s.foot}>
        <span>{device ? "Private to this browser" : "Private to your account"} · Lagos time</span>
        <Link href="/library">{days.length ? "Back to library" : "Start reading"} <ArrowRight size={16}/></Link>
      </div>
    </>}
  </div>;
}

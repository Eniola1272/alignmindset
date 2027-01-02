"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, Flame, Headphones, Layers, Medal, Pencil, Trophy } from "lucide-react";
import { blankDay, dailyMinimum, pageMinimum, shiftDay, type Day } from "@/lib/reader/activity";
import { dashboard, defaults, guestSettings, monthGrid, monthStart, type ReaderSettings } from "@/lib/reader/dashboard";
import s from "./activity.module.css";

import { duration, useReadingDays } from "./use-reading-days";

function label(day: string, format: Intl.DateTimeFormatOptions) {
  return new Date(day).toLocaleDateString("en-GB", {timeZone:"UTC", ...format});
}

const full = {day:"numeric", month:"short"} as const;

function Calendar({days, today}: {days: Day[]; today: string}) {
  const [selected, select] = useState(today);
  const start = monthStart(selected);
  const rows = new Map(days.map(row => [row.day, row]));
  const current = rows.get(selected) ?? blankDay(selected);
  return <section className={s.calendar} aria-label="Reading calendar">
    <div className={s.top}>
      <h2>{label(start, {month:"long", year:"numeric"})}</h2>
      <div>
        <button title="Previous month" onClick={() => select(monthStart(start,-1))}><ChevronLeft size={18}/></button>
        <button onClick={() => select(today)}>Today</button>
        <button title="Next month" disabled={start === monthStart(today)}
          onClick={() => select(monthStart(start,1))}><ChevronRight size={18}/></button>
      </div>
    </div>
    <div className={s.month}>
      {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => <span key={d}>{d}</span>)}
      {monthGrid(start).map((day,i) => {
        if (!day) return <span key={i}/>;
        const row = rows.get(day);
        const time = row ? row.reading + row.listening : 0;
        return <button key={day} disabled={day > today} onClick={() => select(day)}
          aria-label={label(day,full) + ": " + duration(time)} aria-pressed={selected === day}
          aria-current={day === today ? "date" : undefined}
          data-level={time >= dailyMinimum ? "streak" : time ? "active" : "none"}>
          {Number(day.slice(-2))}
        </button>;
      })}
    </div>
    <div className={s.legend}><span>Streak day</span><span>Under 1 min</span></div>
    <div className={s.day} aria-live="polite">
      <b>{label(selected,full)}</b>
      <span>{duration(current.reading)} reading</span>
      <span>{duration(current.listening)} listening</span>
      <span>{current.pages} new {current.pages === 1 ? "page" : "pages"}</span>
    </div>
  </section>;
}

export function Activity({user, initial}: {user?: string; initial: ReaderSettings | null}) {
  const [settings, setSettings] = useState(initial ?? defaults);
  const [device, setDevice] = useState(!user);
  const {days, today, failed, retry} = useReadingDays(user, device);
  const [period, setPeriod] = useState(7);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    if (!user) setSettings(guestSettings());
  }, [user]);

  const stats = days && today ? dashboard(days, today, settings.daily_minutes) : null;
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
        <strong>Readerboard{settings.display_name && " · " + settings.display_name}</strong>
        <h1>Reading activity</h1>
      </div>
      {user ? <div className={s.switcher}>
        {["Account", "This device"].map((text, i) =>
          <button key={text} aria-pressed={device === !!i} onClick={() => {
            if (device === !!i) return;
            setDevice(!!i); setSelected("");
          }}>{text}</button>)}
      </div> : <span>Guest · This browser</span>}
    </div>
    {failed ? <p role="alert">Activity is unavailable. <button className={s.retry} onClick={retry}>Try again</button></p>
    : !days || !focus || !stats ? <p role="status">Loading activity...</p>
    : <>
      {user && <p className={s.scope}>{device ? "Device-only books and earlier PDF activity in this browser." :
        "Align titles, audiobooks and synced PDFs and EPUBs across your devices."}</p>}
      {initial ? <div className={s.goal}>
        <div className={s.ring} role="progressbar" aria-label="Daily goal"
          aria-valuenow={Math.min(100, Math.floor(stats.seconds * 100 / (settings.daily_minutes * 60)))}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45"/>
            <circle cx="50" cy="50" r="45" pathLength="100" strokeDasharray="100"
              strokeDashoffset={100 * stats.remaining / (settings.daily_minutes * 60)}/>
          </svg>
          {stats.remaining ? Math.floor(stats.seconds * 100 / (settings.daily_minutes * 60)) + "%" : <Check size={28}/>}
        </div>
        <div>
          <h2>{stats.remaining ? "Today's goal" : "Goal reached"}</h2>
          <p>{duration(stats.seconds)} of {settings.daily_minutes} min{stats.remaining > 0 && " · " + duration(stats.remaining) + " left"}</p>
        </div>
        <Link href="/library/profile" prefetch={false}><Pencil size={15}/>Edit profile &amp; goal</Link>
      </div> : <p role="status">Your reading profile is unavailable. <button className={s.retry} onClick={() => location.reload()}>Reload</button></p>}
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
            <p>Earn 1 point per new page after {pageMinimum} active seconds. Each essay, EPUB section or audiobook track counts as one page. Read or listen for {dailyMinimum} seconds in a day to earn 5 more points and extend your streak.</p>
            <p>Days reset at midnight in Lagos. Rereading adds time, not extra page points.</p>
          </details>
        </aside>
      </div>
      <div className={s.lower}>
        <Calendar days={days} today={today} key={today}/>
        <section>
          <div className={s.top}>
            <h2>Milestones</h2>
            <strong>{stats.milestones.filter(m => m.value >= m.target).length} of {stats.milestones.length} earned</strong>
          </div>
          <ul className={s.milestones}>
            {stats.milestones.map(m => <li key={m.name} data-earned={m.value >= m.target}>
              <Medal size={23}/>
              <div><b>{m.name}</b><span>{Math.min(m.value,m.target)} / {m.target} {m.unit}</span></div>
              {m.value >= m.target ? <Check aria-label="Earned" size={19}/> :
                <progress aria-label={m.name} value={m.value} max={m.target}/>}
            </li>)}
          </ul>
        </section>
      </div>
      <div className={s.foot}>
        <span>{device ? "Private to this browser" : "Private to your account"} · Lagos time</span>
        <Link href="/library/challenges" prefetch={false}>Weekly challenges <ArrowRight size={16}/></Link>
        <Link href="/library">{days.length ? "Back to library" : "Start reading"} <ArrowRight size={16}/></Link>
      </div>
    </>}
  </div>;
}

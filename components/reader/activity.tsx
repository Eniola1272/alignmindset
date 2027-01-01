"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, Flame, Headphones, Layers, Medal, Pencil, Trophy, X } from "lucide-react";
import { blankDay, dailyMinimum, dayKey, pageMinimum, readHistory, shiftDay, type Day } from "@/lib/reader/activity";
import { dashboard, defaults, guestSettingsKey, monthGrid, monthStart, validSettings, type ReaderSettings } from "@/lib/reader/dashboard";
import { saveReaderSettings } from "@/app/library/actions";
import { useToast } from "@/components/toast-provider";
import reader from "./reader.module.css";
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
  const editor = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const {showToast} = useToast();
  const [device, setDevice] = useState(!user);
  const [days, setDays] = useState<Day[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [period, setPeriod] = useState(7);
  const [today, setToday] = useState("");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    if (user) return;
    try {
      const saved = JSON.parse(localStorage.getItem(guestSettingsKey) || "null");
      if (validSettings(saved)) setSettings(saved);
    } catch { /* Guest preferences are optional. */ }
  }, [user]);

  async function save(form: FormData) {
    const next = {display_name:String(form.get("name")).trim(), daily_minutes:Number(form.get("minutes"))};
    if (!validSettings(next)) return;
    setSaving(true);
    setSaveError(false);
    try {
      if (!user) localStorage.setItem(guestSettingsKey, JSON.stringify(next));
      else if (!await saveReaderSettings(user, next)) throw new Error();
      setSettings(next);
      editor.current?.close();
      showToast({message:"Reading profile saved.",tone:"success"});
    } catch { setSaveError(true); }
    finally { setSaving(false); }
  }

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
            setDays(null); setFailed(false); setDevice(!!i); setSelected("");
          }}>{text}</button>)}
      </div> : <span>Guest · This browser</span>}
    </div>
    {failed ? <p role="alert">Activity is unavailable. <button className={s.retry} onClick={() => setRetry(retry+1)}>Try again</button></p>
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
        <button onClick={() => {
          editor.current?.querySelector("form")?.reset();
          setSaveError(false);
          editor.current?.showModal();
        }}><Pencil size={15}/>Edit profile &amp; goal</button>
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
    <dialog className={reader.auth} ref={editor} aria-labelledby="profile-title" onCancel={e => {if (saving) e.preventDefault();}}>
      <div>
        <button className={reader.dismiss} title="Close" disabled={saving} onClick={() => editor.current?.close()}><X size={19}/></button>
        <h2 id="profile-title">Reading profile</h2>
        <form key={JSON.stringify(settings)} onSubmit={e => {e.preventDefault(); void save(new FormData(e.currentTarget));}}>
          <label>Display name (optional)<input name="name" autoComplete="nickname" maxLength={40} defaultValue={settings.display_name}/></label>
          <label>Daily goal in minutes<input name="minutes" type="number" inputMode="numeric" min={1} max={240} required defaultValue={settings.daily_minutes}/></label>
          <p>{user ? "Private to your account. Account and device reading count separately." : "Saved only in this browser."}</p>
          {saveError && <p role="alert" className={reader.failure}>Could not save your profile. Please try again.</p>}
          <button className={reader.primary} disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
        </form>
      </div>
    </dialog>
  </div>;
}

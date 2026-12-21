// Periods (days, weeks, months) and the grade math built on them.
//
// Period keys (stored with each check-off):
//   daily   "2027-01-04"
//   weekly  "2027-W01"  ISO week: Monday–Sunday, numbered by its ISO year,
//                       so Jan 1–3 2027 belong to 2026-W53.
//   monthly "2027-01"
// Keys of one type sort correctly as plain strings.

import type { HabitType, HabitWithCompletions } from "@shared/schema";
import { applyCurve } from "./gradeUtils";

export type Period = {
  type: HabitType;
  key: string;
  start: Date;
  end: Date;
  /** "4", "W1", "Jan" */
  short: string;
  /** "Mon, Jan 4", "Week 1", "January" */
  label: string;
  /** "Mon", "Jan 4 – 10", "2027" */
  sub: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function isoWeek(date: Date): { year: number; week: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7) };
}

/** Monday of ISO week 1 of an ISO year. */
function isoWeekOneMonday(year: number): Date {
  const jan4 = new Date(year, 0, 4);
  return addDays(jan4, -((jan4.getDay() || 7) - 1));
}

function weeksInIsoYear(year: number): number {
  return isoWeek(new Date(year, 11, 28)).week;
}

function shortRange(start: Date, end: Date): string {
  return start.getMonth() === end.getMonth()
    ? `${MONTHS[start.getMonth()]} ${start.getDate()} – ${end.getDate()}`
    : `${MONTHS[start.getMonth()]} ${start.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}`;
}

function makeDay(d: Date): Period {
  const start = startOfDay(d);
  return {
    type: "daily",
    key: dateKey(start),
    start,
    end: start,
    short: String(start.getDate()),
    label: `${WEEKDAYS[start.getDay()]}, ${MONTHS[start.getMonth()]} ${start.getDate()}`,
    sub: WEEKDAYS[start.getDay()],
  };
}

function makeWeek(year: number, week: number): Period {
  const start = addDays(isoWeekOneMonday(year), (week - 1) * 7);
  const end = addDays(start, 6);
  return {
    type: "weekly",
    key: `${year}-W${pad(week)}`,
    start,
    end,
    short: `W${week}`,
    label: `Week ${week}`,
    sub: shortRange(start, end),
  };
}

function makeMonth(year: number, month: number): Period {
  return {
    type: "monthly",
    key: `${year}-${pad(month + 1)}`,
    start: new Date(year, month, 1),
    end: new Date(year, month + 1, 0),
    short: MONTHS[month],
    label: MONTHS_FULL[month],
    sub: String(year),
  };
}

export function periodFor(type: HabitType, date: Date): Period {
  if (type === "daily") return makeDay(date);
  if (type === "weekly") {
    const { year, week } = isoWeek(date);
    return makeWeek(year, week);
  }
  return makeMonth(date.getFullYear(), date.getMonth());
}

export function periodKeyFor(type: HabitType, date: Date): string {
  return periodFor(type, date).key;
}

export function periodFromKey(type: HabitType, key: string): Period {
  if (type === "daily") return makeDay(parseDateKey(key));
  if (type === "weekly") {
    const [y, w] = key.split("-W").map(Number);
    return makeWeek(y, w);
  }
  const [y, m] = key.split("-").map(Number);
  return makeMonth(y, m - 1);
}

/** Every period of the given year, in order. */
export function periodsInYear(type: HabitType, year: number): Period[] {
  const out: Period[] = [];
  if (type === "daily") {
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = addDays(d, 1)) out.push(makeDay(d));
  } else if (type === "weekly") {
    const n = weeksInIsoYear(year);
    for (let w = 1; w <= n; w++) out.push(makeWeek(year, w));
  } else {
    for (let m = 0; m < 12; m++) out.push(makeMonth(year, m));
  }
  return out;
}

export function shiftPeriod(p: Period, by: number): Period {
  if (p.type === "daily") return makeDay(addDays(p.start, by));
  if (p.type === "weekly") return periodFor("weekly", addDays(p.start, by * 7));
  return makeMonth(p.start.getFullYear(), p.start.getMonth() + by);
}

/** Which year a period is shown under (ISO year for weeks). */
export function periodYear(p: Period): number {
  return Number(p.key.slice(0, 4));
}

/** Days left in the current week/month, including today. */
export function daysLeft(p: Period, now = new Date()): number {
  return Math.round((startOfDay(p.end).getTime() - startOfDay(now).getTime()) / 86400000) + 1;
}

// ---------- grades ----------

export type Stat = { completed: number; total: number; pct: number };

export function makeStat(completed: number, total: number, curve?: { enabled: boolean; value: number }): Stat {
  const raw = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, pct: curve ? applyCurve(raw, curve.enabled, curve.value) : raw };
}

export function createdKey(habit: Pick<HabitWithCompletions, "type" | "createdAt">): string {
  return periodKeyFor(habit.type, parseDateKey(habit.createdAt || dateKey(new Date())));
}

export function isActiveIn(habit: Pick<HabitWithCompletions, "type" | "createdAt">, key: string): boolean {
  return key >= createdKey(habit);
}

export function isDone(habit: HabitWithCompletions, key: string): boolean {
  return habit.completions.some((c) => c.date === key && c.completed);
}

/** Grade for one day/week/month across the given habits (all of one type). */
export function periodStat(
  habits: HabitWithCompletions[],
  key: string,
  curve?: { enabled: boolean; value: number },
): Stat {
  let total = 0;
  let completed = 0;
  for (const h of habits) {
    if (!isActiveIn(h, key)) continue;
    total++;
    if (isDone(h, key)) completed++;
  }
  return makeStat(completed, total, curve);
}

/** A habit's grade for a year: every elapsed, non-skipped period since it was added. */
export function habitYearStat(
  habit: HabitWithCompletions,
  year: number,
  skipped: Set<string>,
  curve?: { enabled: boolean; value: number },
  now = new Date(),
): Stat {
  const current = periodKeyFor(habit.type, now);
  const from = createdKey(habit);
  const done = new Set(habit.completions.filter((c) => c.completed).map((c) => c.date));
  let total = 0;
  let completed = 0;
  for (const p of periodsInYear(habit.type, year)) {
    if (p.key > current) break;
    if (p.key < from || skipped.has(p.key)) continue;
    total++;
    if (done.has(p.key)) completed++;
  }
  return makeStat(completed, total, curve);
}

/** Current and best run of completed periods (skipped periods don't break a streak). */
export function habitStreaks(habit: HabitWithCompletions, skipped: Set<string>, now = new Date()) {
  const done = new Set(habit.completions.filter((c) => c.completed).map((c) => c.date));
  const from = createdKey(habit);
  const currentKey = periodKeyFor(habit.type, now);
  let p = periodFromKey(habit.type, from);
  let run = 0;
  let best = 0;
  let current = 0;
  let guard = 0;
  while (p.key <= currentKey && guard++ < 5000) {
    if (skipped.has(p.key)) {
      // neither extends nor breaks
    } else if (done.has(p.key)) {
      run++;
      best = Math.max(best, run);
    } else if (p.key !== currentKey) {
      run = 0;
    }
    if (p.key === currentKey) current = run;
    p = shiftPeriod(p, 1);
  }
  return { current, best };
}

export function unitName(type: HabitType, n: number): string {
  const base = type === "daily" ? "day" : type === "weekly" ? "week" : "month";
  return n === 1 ? base : `${base}s`;
}

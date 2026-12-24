// Periods (days, weeks, months) and the grade math built on them.
//
// Period keys (stored with each check-off):
//   daily   "2027-01-04"
//   weekly  "2027-W01"  ISO week: Monday–Sunday, numbered by its ISO year,
//                       so Jan 1–3 2027 belong to 2026-W53.
//   monthly "2027-01"
//   quarterly "2027-Q1"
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

function makeQuarter(year: number, q: number): Period {
  // q is 0-based and may overflow (shiftPeriod).
  const y = year + Math.floor(q / 4);
  const qq = ((q % 4) + 4) % 4;
  const start = new Date(y, qq * 3, 1);
  const end = new Date(y, qq * 3 + 3, 0);
  return {
    type: "quarterly",
    key: `${y}-Q${qq + 1}`,
    start,
    end,
    short: `Q${qq + 1}`,
    label: `Q${qq + 1} ${y}`,
    sub: `${MONTHS[qq * 3]} – ${MONTHS[qq * 3 + 2]}`,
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
  if (type === "quarterly") return makeQuarter(date.getFullYear(), Math.floor(date.getMonth() / 3));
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
  if (type === "quarterly") {
    const [y, q] = key.split("-Q").map(Number);
    return makeQuarter(y, (q || 1) - 1);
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
  } else if (type === "quarterly") {
    for (let q = 0; q < 4; q++) out.push(makeQuarter(year, q));
  } else {
    for (let m = 0; m < 12; m++) out.push(makeMonth(year, m));
  }
  return out;
}

export function shiftPeriod(p: Period, by: number): Period {
  if (p.type === "daily") return makeDay(addDays(p.start, by));
  if (p.type === "weekly") return periodFor("weekly", addDays(p.start, by * 7));
  if (p.type === "quarterly") return makeQuarter(p.start.getFullYear(), Math.floor(p.start.getMonth() / 3) + by);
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

// ---------- schedules ----------

type HabitLike = HabitWithCompletions;

export function addDaysTo(d: Date, n: number): Date {
  return addDays(d, n);
}

/** Every day key of a period. */
export function daysOf(p: Period): string[] {
  const out: string[] = [];
  for (let d = startOfDay(p.start); d <= p.end; d = addDays(d, 1)) out.push(dateKey(d));
  return out;
}

export function createdKey(habit: Pick<HabitLike, "type" | "createdAt">): string {
  return periodKeyFor(habit.type, parseDateKey(habit.createdAt || dateKey(new Date())));
}

/** 1 = Monday … 7 = Sunday */
export function isoWeekday(d: Date): number {
  return d.getDay() || 7;
}

/** True if any day of the period falls in one of the habit's pauses. */
export function isPausedIn(habit: Pick<HabitLike, "pauses">, p: Period): boolean {
  if (!habit.pauses?.length) return false;
  const from = dateKey(p.start);
  const to = dateKey(p.end);
  return habit.pauses.some((x) => x.from <= to && (x.to === null || x.to >= from));
}

/** True if the habit is paused right now. */
export function isPausedNow(habit: Pick<HabitLike, "pauses">, now = new Date()): boolean {
  const k = dateKey(now);
  return !!habit.pauses?.some((x) => x.from <= k && (x.to === null || x.to >= k));
}

export function scheduledDays(habit: Pick<HabitLike, "type" | "days">): number[] | null {
  if (habit.type !== "daily" || !habit.days?.length || habit.days.length >= 7) return null;
  return habit.days;
}

/**
 * Is the habit on the list for this period? (Added by then, not paused, and on
 * one of its days.) Unlike isScheduled, a "no chance today" period still counts
 * as due here, so it can be listed with an Undo.
 */
export function isDue(habit: Pick<HabitLike, "type" | "createdAt" | "pauses" | "days">, key: string): boolean {
  if (key < createdKey(habit)) return false;
  const p = periodFromKey(habit.type, key);
  if (isPausedIn(habit, p)) return false;
  const days = scheduledDays(habit);
  if (days && !days.includes(isoWeekday(p.start))) return false;
  return true;
}

/** Is the habit graded in this period? Due, and not marked "didn't come up". */
export function isScheduled(habit: Pick<HabitLike, "type" | "createdAt" | "pauses" | "days" | "noChance">, key: string): boolean {
  if (habit.noChance?.includes(key)) return false;
  return isDue(habit, key);
}

/** A situational habit that had no chance to happen this period: neutral for grades and streaks. */
export function isNoChance(habit: Pick<HabitLike, "noChance">, key: string): boolean {
  return !!habit.noChance?.includes(key);
}

/** Bonus habits never lower the daily or period grade. */
export const isCore = (habit: Pick<HabitLike, "bonus">) => !habit.bonus;

/** Marked as not happening this period (e.g. "had a drink on a no-alcohol day"): a miss that counts now. */
export function isMissedOn(habit: Pick<HabitLike, "missedOn">, key: string): boolean {
  return !!habit.missedOn?.includes(key);
}

/** Kept for older call sites: same as isScheduled. */
export const isActiveIn = isScheduled;

/** How many different days a week a weekly habit is due (1 for everything else). */
export function weeklyTarget(habit: Pick<HabitLike, "type" | "timesPerWeek">): number {
  if (habit.type !== "weekly") return 1;
  return Math.min(7, Math.max(1, Math.round(habit.timesPerWeek || 1)));
}

const markCache = new WeakMap<object, Set<string>>();
/** The keys the habit has been checked off for (days, weeks or months). */
export function marks(habit: HabitLike): Set<string> {
  let s = markCache.get(habit.completions);
  if (!s) {
    s = new Set(habit.completions.filter((c) => c.completed).map((c) => c.date));
    markCache.set(habit.completions, s);
  }
  return s;
}

export type Progress = { count: number; target: number; done: boolean };

/** How far along a habit is in one period. Weekly "N times" habits count checked days. */
/** How much of an amount habit was done on a day (e.g. 5 of 8 glasses). */
export function amountOn(habit: HabitLike, key: string): number {
  const c = habit.completions.find((x) => x.date === key);
  if (!c) return 0;
  return c.value ?? (c.completed ? habit.amount?.target ?? 1 : 0);
}

/** "5/8", "12/20 min" style label for small spaces. */
export function compactAmount(n: number): string {
  if (n >= 10000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(n * 10) / 10);
}

export function progressIn(habit: HabitLike, key: string): Progress {
  const set = marks(habit);
  if (habit.amount) {
    const done = set.has(key);
    const target = habit.amount.target;
    return { count: Math.min(amountOn(habit, key), target), target, done };
  }
  const target = weeklyTarget(habit);
  if (target <= 1 || !key.includes("-W")) {
    const done = set.has(key);
    return { count: done ? 1 : 0, target: 1, done };
  }
  const p = periodFromKey("weekly", key);
  const count = daysOf(p).filter((d) => set.has(d)).length;
  // A whole-week check from before the habit had a target counts as done.
  const done = count >= target || set.has(key);
  return { count: done ? Math.max(count, target) : count, target, done };
}

export function isDone(habit: HabitLike, key: string): boolean {
  return progressIn(habit, key).done;
}

/**
 * The check-off changes a tap should make.
 * Simple habits flip the period. Weekly "N times" habits mark today in the
 * current week; in other weeks a tap adds a day until the target is met,
 * then clears the week.
 */
export function tapChanges(habit: HabitLike, key: string, now = new Date()): { add: string[]; remove: string[] } {
  const set = marks(habit);
  if (weeklyTarget(habit) <= 1) return set.has(key) ? { add: [], remove: [key] } : { add: [key], remove: [] };
  const p = periodFromKey("weekly", key);
  const days = daysOf(p);
  const today = dateKey(now);
  if (days.includes(today)) {
    return set.has(today) ? { add: [], remove: [today] } : { add: [today], remove: [] };
  }
  const prog = progressIn(habit, key);
  if (prog.done) return { add: [], remove: [...days.filter((d) => set.has(d)), ...(set.has(key) ? [key] : [])] };
  const next = days.find((d) => !set.has(d));
  return next ? { add: [next], remove: [] } : { add: [], remove: [] };
}

const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Mon, Wed, Fri", "Weekdays", "3 times a week" — or null for the plain every-period schedule. */
export function scheduleLabel(habit: Pick<HabitLike, "type" | "days" | "timesPerWeek">): string | null {
  const days = scheduledDays(habit);
  if (days) {
    const k = days.join("");
    if (k === "12345") return "Weekdays";
    if (k === "67") return "Weekends";
    return days.map((d) => DAY_SHORT[d - 1]).join(", ");
  }
  const t = weeklyTarget(habit);
  return t > 1 ? `${t} times a week` : null;
}

/** Would tapping now finish the habit for this period? (Used to animate it away.) */
export function wouldComplete(habit: HabitLike, key: string, now = new Date()): boolean {
  const ch = tapChanges(habit, key, now);
  if (!ch.add.length) return false;
  const prog = progressIn(habit, key);
  if (prog.target <= 1) return true;
  return prog.count + ch.add.length - ch.remove.length >= prog.target;
}

// ---------- "how you showed up" ratings ----------

export const RATING_LABELS = ["Very poor", "Poor", "Below average", "Average", "Above average", "Strong", "Excellent"];

/** When on, a rated check-off earns partial credit (set from the profile by useHabits). */
let ratingCredit = false;
export function setRatingCredit(on: boolean) {
  ratingCredit = on;
}
export const ratingCreditOn = () => ratingCredit;

export function ratingOn(habit: HabitLike, key: string): number | undefined {
  const r = habit.completions.find((c) => c.date === key)?.rating;
  return typeof r === "number" && r >= 1 && r <= 7 ? r : undefined;
}

/** Credit for a rating: doing it earns at least half; 7 earns full (1 → 50%, 4 → 75%, 7 → 100%). */
export function ratingToCredit(r: number): number {
  return 0.5 + (0.5 * (Math.min(7, Math.max(1, r)) - 1)) / 6;
}

/** How much a done period counts toward grades: 1, or less for a low rating when partial credit is on. */
export function creditFor(habit: HabitLike, key: string): number {
  if (!ratingCredit || !habit.rate) return 1;
  const r = ratingOn(habit, key);
  return r ? ratingToCredit(r) : 1;
}

/** Average rating over a set of keys (or all of them), with how many ratings it's from. */
export function showedUp(habit: HabitLike, from?: string, to?: string): { avg: number; count: number } {
  let sum = 0;
  let count = 0;
  for (const c of habit.completions) {
    if (!c.completed || typeof c.rating !== "number") continue;
    if ((from && c.date < from) || (to && c.date > to)) continue;
    sum += c.rating;
    count++;
  }
  return { avg: count ? Math.round((sum / count) * 10) / 10 : 0, count };
}

// ---------- grades ----------

export type Stat = { completed: number; total: number; pct: number };

/** `score` (defaults to completed) is what the % is from: done periods weighted by rating credit. */
export function makeStat(completed: number, total: number, curve?: { enabled: boolean; value: number }, score = completed): Stat {
  const raw = total > 0 ? Math.round((score / total) * 100) : 0;
  return { completed, total, pct: curve ? applyCurve(raw, curve.enabled, curve.value) : raw };
}

/** Progress for one day/week/month across the given habits (all of one type). */
export function periodStat(
  habits: HabitWithCompletions[],
  key: string,
  curve?: { enabled: boolean; value: number },
): Stat {
  let total = 0;
  let completed = 0;
  let score = 0;
  for (const h of habits) {
    if (!isScheduled(h, key) || !isCore(h)) continue;
    total++;
    if (isDone(h, key)) {
      completed++;
      score += creditFor(h, key);
    }
  }
  return makeStat(completed, total, curve, score);
}

/** Bonus habits done in a period (shown as extra credit). */
export function bonusDone(habits: HabitWithCompletions[], key: string): number {
  return habits.filter((h) => h.bonus && isScheduled(h, key) && isDone(h, key)).length;
}

/**
 * A habit's grade for a year: every elapsed, due, non-skipped period since it
 * was added. The period in progress only counts once it's done.
 */
export function habitYearStat(
  habit: HabitWithCompletions,
  year: number,
  skipped: Set<string>,
  curve?: { enabled: boolean; value: number },
  now = new Date(),
): Stat {
  const current = periodKeyFor(habit.type, now);
  let total = 0;
  let completed = 0;
  let score = 0;
  for (const p of periodsInYear(habit.type, year)) {
    if (p.key > current) break;
    if (skipped.has(p.key) || !isScheduled(habit, p.key)) continue;
    const done = isDone(habit, p.key);
    if (p.key === current && !done && !isMissedOn(habit, p.key)) continue;
    total++;
    if (done) {
      completed++;
      score += creditFor(habit, p.key);
    }
  }
  return makeStat(completed, total, curve, score);
}

/**
 * Overall grade from daily habits: the average of each day's completion %.
 * Today only counts once everything due today is done (or marked as not happening).
 */
export function dailyAverage(
  daily: HabitWithCompletions[],
  from: Date,
  to: Date,
  skipped: Set<string>,
  now = new Date(),
) {
  const todayK = dateKey(now);
  let sum = 0;
  let days = 0;
  let completedTotal = 0;
  let perfectDays = 0;
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const key = dateKey(d);
    if (key > todayK) break;
    if (skipped.has(key)) continue;
    let total = 0;
    let completed = 0;
    let score = 0;
    let given = 0;
    for (const h of daily) {
      if (!isScheduled(h, key) || !isCore(h)) continue;
      total++;
      if (marks(h).has(key)) {
        completed++;
        score += creditFor(h, key);
      } else if (isMissedOn(h, key)) given++;
    }
    if (total === 0) continue;
    completedTotal += completed;
    // Today counts once every habit is either done or marked as not happening.
    if (key === todayK && completed + given < total) continue;
    if (completed === total) perfectDays++;
    sum += (score / total) * 100;
    days++;
  }
  return { pct: days ? Math.round(sum / days) : 0, days, completed: completedTotal, perfectDays };
}

/** Current and best run of completed periods. Skipped, paused and off days don't break a streak. */
export function habitStreaks(habit: HabitWithCompletions, skipped: Set<string>, now = new Date()) {
  const from = createdKey(habit);
  const currentKey = periodKeyFor(habit.type, now);
  let p = periodFromKey(habit.type, from);
  let run = 0;
  let best = 0;
  let current = 0;
  let guard = 0;
  while (p.key <= currentKey && guard++ < 5000) {
    if (skipped.has(p.key) || !isScheduled(habit, p.key)) {
      // neither extends nor breaks
    } else if (isDone(habit, p.key)) {
      run++;
      best = Math.max(best, run);
    } else if (p.key !== currentKey || isMissedOn(habit, p.key)) {
      run = 0;
    }
    if (p.key === currentKey) current = run;
    p = shiftPeriod(p, 1);
  }
  return { current, best };
}

export function unitName(type: HabitType, n: number): string {
  const base = type === "daily" ? "day" : type === "weekly" ? "week" : type === "quarterly" ? "quarter" : "month";
  return n === 1 ? base : `${base}s`;
}

/** "today", "this week", "this month", "this quarter" (or "that day" for other days). */
export function periodWord(type: HabitType, key: string, now = new Date()): string {
  if (type === "daily") return key === dateKey(now) ? "today" : "that day";
  return `this ${unitName(type, 1)}`;
}

export const TYPE_LABEL: Record<HabitType, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" };

// The on-device coach: reads your history and turns it into tips, nudges,
// a weekly recap and achievements. Everything here is plain calculation on
// data already on the phone; nothing is sent anywhere.

import type { HabitType, HabitWithCompletions } from "@shared/schema";
import { calculateGrade } from "./gradeUtils";
import {
  addDaysTo,
  createdKey,
  daysLeft,
  dateKey,
  habitStreaks,
  isDone,
  isMissedOn,
  isScheduled,
  marks,
  parseDateKey,
  periodFor,
  progressIn,
  shiftPeriod,
  unitName,
  weeklyTarget,
  type Period,
} from "./periods";

export type Skipped = Record<HabitType, Set<string>>;
type Habit = HabitWithCompletions;

export type CoachState = {
  /** Week key of the last weekly recap the user closed. */
  recapSeen?: string;
  /** A habit picked to focus on for one week. */
  focus?: { habitId: string; week: string } | null;
  /** Habit id → day a "try an easier schedule" suggestion was dismissed. */
  dismissed?: Record<string, string>;
  /** Achievement ids already celebrated. */
  seen?: string[];
  /** Habits you committed to doing in a given period (day, week, …). */
  commitments?: Commitment[];
  /** "Maybe later" on a commitment proposal: habit id → period key it was waved off for. */
  laterFor?: Record<string, string>;
};

export type Commitment = { habitId: string; key: string; at: string };

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// ---------- day summaries (daily habits) ----------

export type Day = { key: string; due: number; done: number; skipped: boolean; weekday: number };

/** One entry per day from the first daily habit until today: how many were due and done. */
export function buildDays(habits: Habit[], skipped: Skipped, now: Date): Day[] {
  // Core habits only: bonus habits never lower a day.
  const daily = habits.filter((h) => h.type === "daily" && !h.bonus);
  if (!daily.length) return [];
  const today = dateKey(now);
  const start = daily.map((h) => h.createdAt).filter(Boolean).sort()[0] ?? today;
  const out: Day[] = [];
  for (let d = parseDateKey(start); dateKey(d) <= today; d = addDaysTo(d, 1)) {
    const key = dateKey(d);
    let due = 0;
    let done = 0;
    for (const h of daily) {
      if (!isScheduled(h, key)) continue;
      due++;
      if (marks(h).has(key)) done++;
    }
    out.push({ key, due, done, skipped: skipped.daily.has(key), weekday: d.getDay() || 7 });
  }
  return out;
}

const counts = (d: Day) => !d.skipped && d.due > 0;
const isPerfect = (d: Day) => counts(d) && d.done === d.due;
const pctOf = (d: Day) => Math.round((d.done / d.due) * 100);

/** Perfect days in a row, ending today (if today is already perfect) or yesterday. */
export function perfectStreak(days: Day[]): number {
  let n = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    const isToday = i === days.length - 1;
    if (!counts(d)) continue;
    if (isPerfect(d)) n++;
    else if (isToday) continue; // today still in progress
    else break;
  }
  return n;
}

/** Average daily % between two day keys (inclusive). Today counts only once it's perfect. */
export function rangeAvg(days: Day[], from: string, to: string, today: string) {
  let sum = 0;
  let n = 0;
  for (const d of days) {
    if (d.key < from || d.key > to || !counts(d)) continue;
    if (d.key === today && !isPerfect(d)) continue;
    sum += pctOf(d);
    n++;
  }
  return { pct: n ? Math.round(sum / n) : 0, n };
}

// ---------- per-habit windows ----------

/** How a habit did over its last few finished periods (28 days, 6 weeks or 4 months). */
export function recentRecord(h: Habit, skipped: Skipped, now: Date) {
  const n = h.type === "daily" ? 28 : h.type === "weekly" ? 6 : 4;
  let p = periodFor(h.type, now);
  let due = 0;
  let done = 0;
  for (let i = 0; i < n; i++) {
    p = shiftPeriod(p, -1);
    if (!isScheduled(h, p.key) || skipped[h.type].has(p.key)) continue;
    due++;
    if (isDone(h, p.key)) done++;
  }
  return { due, done, pct: due ? Math.round((done / due) * 100) : 0 };
}

/** Habits that have been under 40% for a while (enough history to be sure). */
export function strugglingHabits(habits: Habit[], skipped: Skipped, now: Date): Habit[] {
  return habits.filter((h) => {
    if (h.type === "monthly") return false;
    const r = recentRecord(h, skipped, now);
    return r.due >= (h.type === "daily" ? 8 : 4) && r.pct < 40;
  });
}

/** The habit's last due day before today (within a week), or null. */
function previousDueDay(h: Habit, skipped: Skipped, now: Date): string | null {
  for (let i = 1; i <= 7; i++) {
    const k = dateKey(addDaysTo(now, -i));
    if (skipped.daily.has(k)) continue;
    if (isScheduled(h, k)) return k;
  }
  return null;
}

/** Daily habits missed last time they were due and not done yet today: "don't miss twice". */
export function missedLastTime(habits: Habit[], skipped: Skipped, now: Date): Set<string> {
  const today = dateKey(now);
  const out = new Set<string>();
  if (skipped.daily.has(today)) return out;
  for (const h of habits) {
    if (h.type !== "daily" || !isScheduled(h, today) || marks(h).has(today) || isMissedOn(h, today)) continue;
    const prev = previousDueDay(h, skipped, now);
    if (prev && prev >= h.createdAt && !marks(h).has(prev)) out.add(h.id);
  }
  return out;
}

// ---------- suggestions for struggling habits ----------

export type Suggestion = { id: string; label: string; detail: string; patch: Record<string, unknown> | "pause" };

export function suggestionsFor(h: Habit): Suggestion[] {
  const out: Suggestion[] = [];
  if (h.type === "daily") {
    const days = h.days?.length ? h.days : [1, 2, 3, 4, 5, 6, 7];
    if (days.length > 3) out.push({ id: "mwf", label: "3 days a week", detail: "Mon, Wed and Fri only", patch: { days: [1, 3, 5] } });
    if (days.length > 5 || days.includes(6) || days.includes(7))
      out.push({ id: "weekdays", label: "Weekdays only", detail: "Take weekends off", patch: { days: [1, 2, 3, 4, 5] } });
  }
  if (h.type === "weekly" && weeklyTarget(h) > 1) {
    const t = weeklyTarget(h) - 1;
    out.push({ id: "fewer", label: t === 1 ? "Once a week" : `${t} times a week`, detail: "One fewer each week", patch: { timesPerWeek: t } });
  }
  out.push({ id: "pause", label: "Pause it", detail: "Come back when you're ready", patch: "pause" });
  return out;
}

// ---------- tips ----------

export type Tip = { id: string; emoji: string; title: string; body: string; href?: string };

export function coachTips(habits: Habit[], skipped: Skipped, days: Day[], now: Date): Tip[] {
  const tips: Tip[] = [];
  const today = dateKey(now);
  const todayDay = days.find((d) => d.key === today);
  const dailyToday = habits.filter((h) => h.type === "daily" && !h.bonus && isScheduled(h, today));
  const givenUp = dailyToday.filter((h) => !marks(h).has(today) && isMissedOn(h, today));
  const left = dailyToday.filter((h) => !marks(h).has(today) && !isMissedOn(h, today));
  const whyOf = (h: Habit) => (h.why ? ` Remember why: "${h.why}"` : "");

  if (todayDay && !todayDay.skipped && todayDay.due > 0) {
    if (left.length === 0 && givenUp.length > 0) {
      tips.push({
        id: "settled",
        emoji: "🌙",
        title: "Today's settled",
        body:
          todayDay.done > 0
            ? `${todayDay.done} of ${todayDay.due} done. Owning the misses is part of the habit. Tomorrow's a fresh start.`
            : "Not every day goes to plan. Being honest about it is how habits stick. Tomorrow's a fresh start.",
      });
    } else if (left.length === 0) {
      const streak = perfectStreak(days);
      tips.push({
        id: "perfect",
        emoji: "🎉",
        title: "Perfect day locked in",
        body: streak > 1 ? `That's ${streak} perfect days in a row. Rest easy, you earned it.` : "Every daily habit done. That's an A+ day.",
      });
    } else {
      const pct = Math.round((todayDay.done / todayDay.due) * 100);
      const names = left.slice(0, 2).map((h) => `${h.emoji} ${h.title}`).join(" and ");
      tips.push({
        id: "lockin",
        emoji: "🎯",
        title: givenUp.length ? `${left.length} more to finish today` : `${left.length} more for a perfect day`,
        body:
          todayDay.done > 0
            ? `You're at ${calculateGrade(pct)} (${pct}%) so far. ${names}${left.length > 2 ? " and the rest" : ""} would ${givenUp.length ? "finish the day strong" : "make it an A+"}.`
            : `Start with an easy one: ${names}${left.length > 2 ? "…" : ""}. The first check-off is the hardest.`,
      });
    }
  }

  // Missed last time: don't miss twice.
  const missed = missedLastTime(habits, skipped, now);
  if (missed.size) {
    const list = habits.filter((h) => missed.has(h.id));
    const first = list[0];
    tips.push({
      id: "twice",
      emoji: "⚠️",
      title: "Don't miss twice",
      body:
        list.length === 1
          ? `You missed ${first.emoji} ${first.title} last time. Doing it today keeps the habit alive.${whyOf(first)}`
          : `You missed ${list.length} habits last time, including ${first.emoji} ${first.title}. One slip is normal; two starts a new pattern.`,
    });
  }

  // Streaks close to a record (or setting one).
  for (const h of habits) {
    if (h.type === "monthly") continue;
    const cur = periodFor(h.type, now);
    if (!isScheduled(h, cur.key) || isDone(h, cur.key) || skipped[h.type].has(cur.key)) continue;
    const s = habitStreaks(h, skipped[h.type], now);
    const gap = s.best - s.current;
    if (s.best >= 5 && s.current > 0 && gap >= 0 && gap <= 3) {
      tips.push(
        gap === 0
          ? {
              id: `record-${h.id}`,
              emoji: "🏆",
              title: `${h.title}: best streak ever`,
              body: `${s.current} ${unitName(h.type, s.current)} in a row, your longest yet. Keep it going ${h.type === "daily" ? "today" : "this week"}.`,
              href: `/habits/${h.id}`,
            }
          : {
              id: `near-${h.id}`,
              emoji: "🔥",
              title: `${h.title} is ${gap + 1} ${unitName(h.type, gap + 1)} from a record`,
              body: `You're on ${s.current} in a row; your best is ${s.best}.`,
              href: `/habits/${h.id}`,
            },
      );
    }
  }

  // "N times a week" goals that need every remaining day.
  for (const h of habits) {
    if (h.type !== "weekly" || weeklyTarget(h) <= 1) continue;
    const week = periodFor("weekly", now);
    if (!isScheduled(h, week.key) || skipped.weekly.has(week.key)) continue;
    const prog = progressIn(h, week.key);
    if (prog.done) continue;
    const need = prog.target - prog.count;
    const doneToday = marks(h).has(today);
    const left = daysLeft(week, now) - (doneToday ? 1 : 0);
    if (need > 0 && need >= left && left > 0) {
      tips.push({
        id: `tight-${h.id}`,
        emoji: "⏳",
        title: `${h.title}: ${need} more this week`,
        body: need === left ? `That's every day left this week. Today counts!` : `Only ${left} days left, so this week will be tough. Get what you can.`,
      });
    }
  }

  // Monthly habits running out of time.
  const month = periodFor("monthly", now);
  const monthLeft = daysLeft(month, now);
  if (monthLeft <= 7) {
    const pending = habits.filter((h) => h.type === "monthly" && isScheduled(h, month.key) && !isDone(h, month.key) && !skipped.monthly.has(month.key));
    if (pending.length) {
      tips.push({
        id: "month-end",
        emoji: "🗓️",
        title: `${monthLeft} ${monthLeft === 1 ? "day" : "days"} left in ${month.label}`,
        body: `Still to do this month: ${pending.slice(0, 3).map((h) => `${h.emoji} ${h.title}`).join(", ")}${pending.length > 3 ? "…" : ""}.`,
      });
    }
  }

  // Slipping habits.
  for (const h of strugglingHabits(habits, skipped, now).slice(0, 2)) {
    const r = recentRecord(h, skipped, now);
    tips.push({
      id: `slip-${h.id}`,
      emoji: "📉",
      title: `${h.title} is slipping`,
      body: `${r.done} of the last ${r.due} ${unitName(h.type, r.due)}. An easier schedule beats giving up.${whyOf(h)}`,
      href: `/habits/${h.id}`,
    });
  }

  // Toughest weekday (needs a few weeks of history).
  const weak = weakestWeekday(days, now);
  if (weak && weak.weekday === (now.getDay() || 7)) {
    tips.push({
      id: "weekday",
      emoji: "📅",
      title: `${WEEKDAY_NAMES[weak.weekday - 1]}s are your toughest day`,
      body: `You average ${weak.pct}% on ${WEEKDAY_NAMES[weak.weekday - 1]}s vs ${weak.overall}% overall. A little planning goes a long way today.`,
    });
  }

  // Doing it, but not showing up well: a rated habit with low recent ratings.
  for (const h of habits) {
    if (!h.rate || h.type !== "daily") continue;
    const recent = h.completions
      .filter((c) => c.completed && typeof c.rating === "number" && c.date <= today)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 7);
    if (recent.length < 3) continue;
    const low = recent.filter((c) => c.rating! <= 3).length;
    if (low >= 3) {
      tips.push({
        id: `showup-${h.id}-${recent[0].date}`,
        emoji: "🪞",
        title: `Showing up for ${h.title.length > 32 ? h.title.slice(0, 30) + "…" : h.title}`,
        body: `You're doing it, but ${low} of the last ${recent.length} times felt like 3 or lower. What would a 5 look like next time? Pick one small thing to do differently.${whyOf(h)}`,
        href: `/habits/${h.id}`,
      });
      break;
    }
  }

  if (!tips.length) {
    tips.push({ id: "default", emoji: "🌱", title: "Small steps add up", body: "Consistency beats intensity. Show up today, even if it's a small version of the habit." });
  }
  return tips;
}

/** The weekday with the lowest average over the last 8 weeks, if clearly lower than the rest. */
export function weakestWeekday(days: Day[], now: Date) {
  const from = dateKey(addDaysTo(now, -56));
  const today = dateKey(now);
  const by: Record<number, number[]> = {};
  const all: number[] = [];
  for (const d of days) {
    if (d.key < from || d.key >= today || !counts(d)) continue;
    (by[d.weekday] ??= []).push(pctOf(d));
    all.push(pctOf(d));
  }
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  if (all.length < 21) return null;
  let worst: { weekday: number; pct: number } | null = null;
  for (const [w, xs] of Object.entries(by)) {
    if (xs.length < 4) continue;
    const pct = avg(xs);
    if (!worst || pct < worst.pct) worst = { weekday: Number(w), pct };
  }
  const overall = avg(all);
  return worst && overall - worst.pct >= 10 ? { ...worst, overall } : null;
}

// ---------- encouragement line ----------

export function encouragement(days: Day[], now: Date): string {
  const today = dateKey(now);
  const t = days.find((d) => d.key === today);
  const y = [...days].reverse().find((d) => d.key < today && counts(d));
  const streak = perfectStreak(days);
  const hour = now.getHours();
  if (t?.skipped) return "Rest day. Recharging counts too.";
  if (!t || t.due === 0) return "Nothing due today. Enjoy it.";
  const left = t.due - t.done;
  if (left === 0) return streak > 1 ? `${streak} perfect days in a row. You're on fire.` : "All done for today. Nicely handled.";
  if (streak >= 2) return `${streak}-day perfect streak on the line. Keep it rolling.`;
  if (t.done === 0 && hour < 12) return `Fresh start: ${t.due} ${t.due === 1 ? "habit" : "habits"} on the list today.`;
  if (y && isPerfect(y) && t.done === 0) return "Yesterday was perfect. Let's go again.";
  if (y && pctOf(y) < 50 && t.done === 0) return "Yesterday was rough. Today's a clean slate.";
  if (hour >= 18) return `${left} left. A strong finish is still on the table.`;
  if (t.done / t.due >= 0.5) return `Over halfway there. ${left} to go.`;
  return "Small steps, every day.";
}

// ---------- weekly recap ----------

export type Recap = {
  week: Period;
  pct: number;
  prevPct: number | null;
  perfectDays: number;
  improved?: { habit: Habit; from: number; to: number };
  slipped?: { habit: Habit; from: number; to: number };
  focus?: Habit;
};

function habitPctIn(h: Habit, p: Period, skipped: Skipped) {
  let due = 0;
  let done = 0;
  for (let d = new Date(p.start); d <= p.end; d = addDaysTo(d, 1)) {
    const k = dateKey(d);
    if (skipped.daily.has(k) || !isScheduled(h, k)) continue;
    due++;
    if (marks(h).has(k)) done++;
  }
  return due ? { pct: Math.round((done / due) * 100), due } : null;
}

/** Last week (Mon–Sun) compared with the week before, with a suggested focus habit. */
export function weeklyRecap(habits: Habit[], skipped: Skipped, days: Day[], now: Date): Recap | null {
  const last = shiftPeriod(periodFor("weekly", now), -1);
  const prev = shiftPeriod(last, -1);
  const today = dateKey(now);
  const lw = rangeAvg(days, dateKey(last.start), dateKey(last.end), today);
  if (lw.n < 3) return null;
  const pw = rangeAvg(days, dateKey(prev.start), dateKey(prev.end), today);
  const perfectDays = days.filter((d) => d.key >= dateKey(last.start) && d.key <= dateKey(last.end) && isPerfect(d)).length;

  let improved: Recap["improved"];
  let slipped: Recap["slipped"];
  let focus: Habit | undefined;
  let focusPct = 101;
  for (const h of habits) {
    if (h.type !== "daily") continue;
    const a = habitPctIn(h, last, skipped);
    if (!a || a.due < 3) continue;
    if (a.pct < 80 && a.pct < focusPct) {
      focus = h;
      focusPct = a.pct;
    }
    const b = habitPctIn(h, prev, skipped);
    if (!b || b.due < 3) continue;
    const delta = a.pct - b.pct;
    if (delta >= 20 && (!improved || delta > improved.to - improved.from)) improved = { habit: h, from: b.pct, to: a.pct };
    if (delta <= -20 && (!slipped || delta < slipped.to - slipped.from)) slipped = { habit: h, from: b.pct, to: a.pct };
  }
  return { week: last, pct: lw.pct, prevPct: pw.n ? pw.pct : null, perfectDays, improved, slipped, focus };
}

// ---------- achievements ----------

export type Achievement = { id: string; emoji: string; title: string; desc: string; earned: boolean; progress?: string };

export function achievements(habits: Habit[], skipped: Skipped, days: Day[], now: Date): Achievement[] {
  const total = habits.reduce((n, h) => n + h.completions.filter((c) => c.completed).length, 0);
  const today = dateKey(now);

  let bestDaily = 0;
  for (const h of habits) if (h.type === "daily") bestDaily = Math.max(bestDaily, habitStreaks(h, skipped.daily, now).best);

  const anyPerfect = days.some((d) => isPerfect(d) && (d.key < today || d.done === d.due));

  // A Monday–Sunday week where every counted day was perfect (at least 5 counted days).
  let perfectWeek = false;
  const byWeek = new Map<string, Day[]>();
  for (const d of days) {
    const wk = periodFor("weekly", parseDateKey(d.key));
    if (dateKey(wk.end) >= today) continue;
    const list = byWeek.get(wk.key) ?? [];
    list.push(d);
    byWeek.set(wk.key, list);
  }
  byWeek.forEach((list) => {
    const counted = list.filter(counts);
    if (counted.length >= 5 && counted.every(isPerfect)) perfectWeek = true;
  });

  // A finished month averaging an A (93%+) from daily habits.
  let aMonth = false;
  const byMonth = new Map<string, Day[]>();
  for (const d of days) {
    const mk = d.key.slice(0, 7);
    if (mk === today.slice(0, 7)) continue;
    const list = byMonth.get(mk) ?? [];
    list.push(d);
    byMonth.set(mk, list);
  }
  byMonth.forEach((list) => {
    const counted = list.filter(counts);
    if (counted.length >= 20 && Math.round(counted.reduce((s, d) => s + pctOf(d), 0) / counted.length) > 93) aMonth = true;
  });

  const weeklyGoal = habits.some((h) => {
    if (h.type !== "weekly" || weeklyTarget(h) <= 1) return false;
    let p = periodFor("weekly", now);
    for (let i = 0; i < 60; i++, p = shiftPeriod(p, -1)) {
      if (p.key < createdKey(h)) break;
      if (progressIn(h, p.key).done) return true;
    }
    return false;
  });

  const streak = (n: number) => ({
    earned: bestDaily >= n,
    progress: bestDaily < n ? `Best so far: ${bestDaily} ${bestDaily === 1 ? "day" : "days"}` : undefined,
  });
  const checks = (n: number) => ({ earned: total >= n, progress: total < n ? `${total} / ${n}` : undefined });

  return [
    { id: "first", emoji: "✅", title: "First step", desc: "Check off your first habit", ...checks(1) },
    { id: "perfect-day", emoji: "🌟", title: "Perfect day", desc: "Finish every daily habit in a day", earned: anyPerfect },
    { id: "streak-7", emoji: "🔥", title: "On a roll", desc: "A 7-day streak on any daily habit", ...streak(7) },
    { id: "weekly-goal", emoji: "🎯", title: "Goal getter", desc: 'Hit a "times a week" goal', earned: weeklyGoal },
    { id: "perfect-week", emoji: "🗓️", title: "Perfect week", desc: "Every daily habit, every day, Monday to Sunday", earned: perfectWeek },
    { id: "checks-100", emoji: "💯", title: "Century", desc: "100 check-offs", ...checks(100) },
    { id: "streak-30", emoji: "⚡", title: "Unstoppable", desc: "A 30-day streak on any daily habit", ...streak(30) },
    { id: "a-month", emoji: "🏅", title: "Straight A's", desc: "Average an A for a whole month", earned: aMonth },
    { id: "checks-500", emoji: "🚀", title: "Five hundred", desc: "500 check-offs", ...checks(500) },
    { id: "streak-100", emoji: "👑", title: "Legend", desc: "A 100-day streak on any daily habit", ...streak(100) },
    { id: "checks-1000", emoji: "🏆", title: "Thousand club", desc: "1,000 check-offs", ...checks(1000) },
  ];
}

// ---------- commitments ----------

/** How many times in a row the habit was due and not done, before the current period. */
export function missRun(h: Habit, skipped: Skipped, now: Date): number {
  const max = h.type === "daily" ? 14 : 6;
  let p = periodFor(h.type, now);
  let run = 0;
  for (let i = 0; i < max; i++) {
    p = shiftPeriod(p, -1);
    if (p.key < createdKey(h)) break;
    if (skipped[h.type].has(p.key) || !isScheduled(h, p.key)) continue;
    if (isDone(h, p.key)) break;
    run++;
  }
  return run;
}

export type CommitProposal = { habit: Habit; key: string; run: number };

/**
 * Core daily and weekly habits missed 2+ times in a row, still open now:
 * the coach suggests committing to them. Worst run first.
 */
export function commitProposals(habits: Habit[], skipped: Skipped, state: CoachState, now: Date): CommitProposal[] {
  const out: CommitProposal[] = [];
  for (const h of habits) {
    if (h.bonus || (h.type !== "daily" && h.type !== "weekly")) continue;
    const key = periodFor(h.type, now).key;
    if (skipped[h.type].has(key) || !isScheduled(h, key) || isDone(h, key) || isMissedOn(h, key)) continue;
    if (state.commitments?.some((c) => c.habitId === h.id && c.key === key)) continue;
    if (state.laterFor?.[h.id] === key) continue;
    const run = missRun(h, skipped, now);
    if (run >= 2) out.push({ habit: h, key, run });
  }
  return out.sort((a, b) => b.run - a.run);
}

/** Today's (this period's) commitments, and how past ones went. */
export function commitmentStatus(habits: Habit[], state: CoachState, now: Date) {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const open: { habit: Habit; key: string; done: boolean }[] = [];
  let kept = 0;
  let total = 0;
  for (const c of state.commitments ?? []) {
    const h = byId.get(c.habitId);
    if (!h) continue;
    const current = periodFor(h.type, now).key === c.key;
    const done = isDone(h, c.key);
    if (current) open.push({ habit: h, key: c.key, done });
    if (!current || done) {
      total++;
      if (done) kept++;
    }
  }
  return { open, kept, total };
}


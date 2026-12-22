import type { HabitWithCompletions, TimeOfDay } from "@shared/schema";

export const TIMES_OF_DAY: { id: TimeOfDay; label: string; emoji: string }[] = [
  { id: "morning", label: "Morning", emoji: "🌅" },
  { id: "afternoon", label: "Afternoon", emoji: "☀️" },
  { id: "evening", label: "Evening", emoji: "🌙" },
];

export function currentTimeOfDay(now = new Date()): TimeOfDay {
  const h = now.getHours();
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

/** Puts each stacked habit straight after the habit it follows (when both are in the list). */
export function stackOrder<T extends Pick<HabitWithCompletions, "id" | "after">>(list: T[]): T[] {
  const ids = new Set(list.map((h) => h.id));
  const children = new Map<string, T[]>();
  const roots: T[] = [];
  for (const h of list) {
    if (h.after && h.after !== h.id && ids.has(h.after)) {
      const arr = children.get(h.after) ?? [];
      arr.push(h);
      children.set(h.after, arr);
    } else roots.push(h);
  }
  const out: T[] = [];
  const seen = new Set<string>();
  const visit = (h: T) => {
    if (seen.has(h.id)) return;
    seen.add(h.id);
    out.push(h);
    for (const c of children.get(h.id) ?? []) visit(c);
  };
  roots.forEach(visit);
  list.forEach(visit); // anything left in a loop
  return out;
}

type Routined = Pick<HabitWithCompletions, "id" | "after" | "timeOfDay">;

/**
 * A habit's routine slot. A stacked habit with no time of its own sits with
 * the habit it follows ("after coffee" lives in the morning if coffee does).
 */
export function effectiveTime(h: Routined, all: Routined[]): TimeOfDay | null {
  const byId = new Map(all.map((x) => [x.id, x]));
  const seen = new Set<string>();
  let cur: Routined | undefined = h;
  while (cur && !seen.has(cur.id)) {
    if (cur.timeOfDay) return cur.timeOfDay;
    seen.add(cur.id);
    cur = cur.after ? byId.get(cur.after) : undefined;
  }
  return null;
}

const SLOT: Record<string, number> = { morning: 0, afternoon: 1, evening: 2 };

/**
 * The order habits are shown in: Morning, Afternoon, Evening, then Anytime;
 * your own order within each; and each stacked habit right after its anchor.
 * `all` is every habit, so anchors that aren't in `list` (e.g. already done) still count.
 */
export function routineOrder<T extends Routined>(list: T[], all: Routined[] = list): T[] {
  const slot = (h: T) => {
    const t = effectiveTime(h, all);
    return t ? SLOT[t] : 3;
  };
  const sorted = list.map((h, i) => ({ h, i, s: slot(h) })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.h);
  return stackOrder(sorted);
}

export type RoutineGroup<T> = { id: TimeOfDay | "anytime"; label: string; emoji: string; habits: T[] };

/** Splits daily habits into Morning / Afternoon / Evening / Anytime, or returns null if none have a time. */
export function groupByTime<T extends Routined>(list: T[], all: Routined[] = list): RoutineGroup<T>[] | null {
  const timeOf = new Map(list.map((h) => [h.id, effectiveTime(h, all)]));
  if (!list.some((h) => timeOf.get(h.id))) return null;
  const groups: RoutineGroup<T>[] = TIMES_OF_DAY.map((t) => ({ ...t, habits: list.filter((h) => timeOf.get(h.id) === t.id) }));
  groups.push({ id: "anytime", label: "Anytime", emoji: "🕒", habits: list.filter((h) => !timeOf.get(h.id)) });
  return groups.filter((g) => g.habits.length > 0);
}

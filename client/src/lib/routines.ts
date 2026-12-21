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

export type RoutineGroup<T> = { id: TimeOfDay | "anytime"; label: string; emoji: string; habits: T[] };

/** Splits daily habits into Morning / Afternoon / Evening / Anytime, or returns null if none have a time. */
export function groupByTime<T extends Pick<HabitWithCompletions, "timeOfDay">>(list: T[]): RoutineGroup<T>[] | null {
  if (!list.some((h) => h.timeOfDay)) return null;
  const groups: RoutineGroup<T>[] = TIMES_OF_DAY.map((t) => ({ ...t, habits: list.filter((h) => h.timeOfDay === t.id) }));
  groups.push({ id: "anytime", label: "Anytime", emoji: "🕒", habits: list.filter((h) => !h.timeOfDay) });
  return groups.filter((g) => g.habits.length > 0);
}

// Life areas (categories): grouping, per-area grades and the weekly focus area.

import type { Category, HabitType, HabitWithCompletions, User } from "@shared/schema";
import { habitYearStat, isoWeek, makeStat, type Stat } from "./periods";

export type AreaGroup<T> = { id: string; label: string; emoji: string; category: Category | null; habits: T[] };

/** Splits habits by area, in the areas' order; habits without one go last. */
export function groupByArea<T extends Pick<HabitWithCompletions, "categoryId">>(list: T[], categories: Category[]): AreaGroup<T>[] {
  const groups: AreaGroup<T>[] = categories.map((c) => ({
    id: c.id,
    label: c.name,
    emoji: c.emoji || "•",
    category: c,
    habits: list.filter((h) => h.categoryId === c.id),
  }));
  const known = new Set(categories.map((c) => c.id));
  groups.push({ id: "none", label: "No area", emoji: "🕒", category: null, habits: list.filter((h) => !h.categoryId || !known.has(h.categoryId)) });
  return groups.filter((g) => g.habits.length > 0);
}

/**
 * An area's grade for a year: every graded period of its core habits, pooled.
 * (Bonus habits only count if there are no core ones.)
 */
export function areaYearStat(
  habits: HabitWithCompletions[],
  year: number,
  skipped: Record<HabitType, Set<string>>,
  curve: { enabled: boolean; value: number },
  now = new Date(),
): Stat {
  const core = habits.filter((h) => !h.bonus);
  let completed = 0;
  let total = 0;
  let score = 0;
  for (const h of core.length ? core : habits) {
    const s = habitYearStat(h, year, skipped[h.type] ?? new Set(), undefined, now);
    completed += s.completed;
    total += s.total;
    score += (s.pct / 100) * s.total;
  }
  return makeStat(completed, total, curve, score);
}

export type FocusSetting = NonNullable<User["focusArea"]>;

export function focusSetting(profile?: User | null): FocusSetting {
  return profile?.focusArea ?? { mode: "rotate" };
}

/** Areas that have at least one habit, in order (the rotation). */
export function rotation(categories: Category[], habits: Pick<HabitWithCompletions, "categoryId">[]): Category[] {
  const used = new Set(habits.map((h) => h.categoryId));
  return categories.filter((c) => used.has(c.id));
}

/** This week's focus area: one area per ISO week in turn, or a fixed one, or none. */
export function focusAreaFor(
  profile: User | null | undefined,
  categories: Category[],
  habits: Pick<HabitWithCompletions, "categoryId">[],
  now = new Date(),
): Category | null {
  const s = focusSetting(profile);
  if (s.mode === "off") return null;
  if (s.mode === "fixed") return categories.find((c) => c.id === s.categoryId) ?? null;
  const list = rotation(categories, habits);
  if (list.length < 2) return null;
  const { year, week } = isoWeek(now);
  return list[(year * 53 + week) % list.length];
}

/** Next week's area in the rotation (for the "up next" hint). */
export function nextFocusArea(profile: User | null | undefined, categories: Category[], habits: Pick<HabitWithCompletions, "categoryId">[], now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + 7);
  return focusAreaFor(profile, categories, habits, d);
}

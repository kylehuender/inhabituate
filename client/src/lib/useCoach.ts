import { useMemo } from "react";
import { useHabits } from "./useHabits";
import { apiRequest, queryClient } from "./queryClient";
import {
  achievements,
  buildDays,
  coachTips,
  encouragement,
  missedLastTime,
  strugglingHabits,
  weeklyRecap,
  type CoachState,
} from "./coach";
import { dateKey, isDone, isMissedOn, isScheduled, periodFor } from "./periods";
import { focusAreaFor } from "./areas";
import type { User } from "@shared/schema";

/** Save part of the coach's memory (kept in the profile, so it's in backups). */
export async function saveCoach(patch: Partial<CoachState>) {
  const user = queryClient.getQueryData<User>(["/api/auth/user"]);
  const coach = { ...(user?.coach ?? {}), ...patch };
  queryClient.setQueryData<User>(["/api/auth/user"], (u) => (u ? { ...u, coach } : u));
  await apiRequest("PATCH", "/api/auth/profile", { coach });
  queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
}

/** Commit to doing a habit in this period (or take it back). */
export function commitTo(habitId: string, key: string, on = true) {
  const user = queryClient.getQueryData<User>(["/api/auth/user"]);
  const list = (user?.coach?.commitments ?? []).filter((c) => !(c.habitId === habitId && c.key === key));
  if (on) list.push({ habitId, key, at: new Date().toISOString() });
  return saveCoach({ commitments: list.slice(-200) });
}

/** Everything the coach knows today, computed once per change to your habits. */
export function useCoach() {
  const { habits, skippedByType, profile, categories } = useHabits();
  const todayKey = dateKey(new Date());
  return useMemo(() => {
    const now = new Date();
    const days = buildDays(habits, skippedByType, now);
    const state: CoachState = profile?.coach ?? {};
    const week = periodFor("weekly", now).key;
    const focus = state.focus && state.focus.week === week ? habits.find((h) => h.id === state.focus!.habitId) ?? null : null;
    const focusArea = focusAreaFor(profile, categories, habits, now);
    const tips = coachTips(habits, skippedByType, days, now);
    if (focusArea) {
      // Nudge the week's focus area: what's left in it today.
      const inArea = habits.filter((h) => h.categoryId === focusArea.id);
      const left = inArea.filter((h) => {
        const k = periodFor(h.type, now).key;
        return isScheduled(h, k) && !isDone(h, k) && !isMissedOn(h, k) && !skippedByType[h.type].has(k);
      });
      const name = `${focusArea.emoji ? focusArea.emoji + " " : ""}${focusArea.name}`;
      tips.splice(Math.min(1, tips.length), 0, {
        id: `area-${focusArea.id}-${week}`,
        emoji: focusArea.emoji || "🧭",
        title: left.length ? `Focus area: ${focusArea.name}` : `${focusArea.name}: all caught up`,
        body: left.length
          ? `${focusArea.description ? focusArea.description + " " : ""}Still open: ${left
              .slice(0, 3)
              .map((h) => `${h.emoji} ${h.title}`)
              .join(", ")}${left.length > 3 ? ` and ${left.length - 3} more` : ""}.`
          : `Everything in ${name} is done for now. That's what this week is about.`,
      });
    }
    return {
      days,
      state,
      tips,
      focusArea,
      line: encouragement(days, now),
      missed: missedLastTime(habits, skippedByType, now),
      struggling: strugglingHabits(habits, skippedByType, now),
      recap: weeklyRecap(habits, skippedByType, days, now),
      achievements: achievements(habits, skippedByType, days, now),
      focus,
      week,
      loaded: !!profile,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits, skippedByType, profile?.coach, profile?.focusArea, categories, todayKey]);
}

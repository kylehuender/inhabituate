// Lets one screen ask a Daily/Weekly/Monthly screen to open on a given
// period (e.g. tapping a day in Today's week strip).
import type { HabitType } from "@shared/schema";

const pending: Partial<Record<HabitType, string>> = {};

export function focusPeriod(type: HabitType, key: string) {
  pending[type] = key;
}

/** Returns and clears the requested period for this screen, if any. */
export function takeFocusedPeriod(type: HabitType): string | undefined {
  const key = pending[type];
  delete pending[type];
  return key;
}

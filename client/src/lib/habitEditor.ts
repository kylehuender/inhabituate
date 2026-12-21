import { useSyncExternalStore } from "react";

// Which habit the shared edit sheet is showing (null when closed).
// Any habit row can open it with a long press.
let current: string | null = null;
const listeners = new Set<() => void>();

export function openHabitEditor(habitId: string | null) {
  current = habitId;
  listeners.forEach((l) => l());
}

export function useHabitEditorTarget() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

import { useSyncExternalStore } from "react";

// The "how did you show up?" bar: which habit and period it's asking about.
type Target = { habitId: string; key: string; at: number } | null;
let target: Target = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

export function askRating(habitId: string, key: string) {
  target = { habitId, key, at: Date.now() };
  emit();
}
export function closeRating() {
  target = null;
  emit();
}
export const useRatingTarget = () => useSyncExternalStore(subscribe, () => target);

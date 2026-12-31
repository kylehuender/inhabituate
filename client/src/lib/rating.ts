import { useSyncExternalStore } from "react";
import { closeAmount } from "./amount";

// The "how did you show up?" bar: which habit and period it's asking about.
/** `thenWriteIn`: open the write-in sheet once the rating is picked or skipped. */
type Target = { habitId: string; key: string; at: number; thenWriteIn?: boolean } | null;
let target: Target = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

export function askRating(habitId: string, key: string, thenWriteIn = false) {
  closeAmount(); // the amount sheet would cover the rating card
  target = { habitId, key, at: Date.now(), thenWriteIn };
  emit();
}
export function closeRating() {
  target = null;
  emit();
}
export const useRatingTarget = () => useSyncExternalStore(subscribe, () => target);

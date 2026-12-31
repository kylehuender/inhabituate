import { useSyncExternalStore } from "react";
import { closeAmount } from "./amount";

// Which write-in habit's sheet is open, and for which period.
type Target = { habitId: string; key: string } | null;
let target: Target = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function openWriteIn(habitId: string, key: string) {
  closeAmount(); // one sheet at a time (amount habits write after reaching the goal)
  target = { habitId, key };
  listeners.forEach((l) => l());
}
export function closeWriteIn() {
  target = null;
  listeners.forEach((l) => l());
}
export const useWriteInTarget = () => useSyncExternalStore(subscribe, () => target);

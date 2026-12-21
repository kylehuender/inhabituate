import { useSyncExternalStore } from "react";

// Which amount habit's sheet is open (and for which day), plus the one
// running timer. The timer lives in localStorage so it keeps counting
// when the app is closed.

type Target = { habitId: string; key: string } | null;
export type RunningTimer = { habitId: string; key: string; startedAt: number };

const TIMER_KEY = "inhabituate-timer";
let target: Target = null;
let timer: RunningTimer | null = readTimer();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function readTimer(): RunningTimer | null {
  try {
    const t = JSON.parse(localStorage.getItem(TIMER_KEY) ?? "null");
    return t && typeof t.startedAt === "number" ? t : null;
  } catch {
    return null;
  }
}

export function openAmount(habitId: string, key: string) {
  target = { habitId, key };
  emit();
}
export function closeAmount() {
  target = null;
  emit();
}
export const useAmountTarget = () => useSyncExternalStore(subscribe, () => target);

export function startTimer(habitId: string, key: string) {
  timer = { habitId, key, startedAt: Date.now() };
  localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
  emit();
}
/** Stops the timer and returns the whole minutes it ran (at least 1 if it ran 30 seconds). */
export function stopTimer(): { habitId: string; key: string; minutes: number } | null {
  if (!timer) return null;
  const t = timer;
  timer = null;
  localStorage.removeItem(TIMER_KEY);
  emit();
  return { habitId: t.habitId, key: t.key, minutes: Math.round((Date.now() - t.startedAt) / 60000) };
}
export function cancelTimer() {
  timer = null;
  localStorage.removeItem(TIMER_KEY);
  emit();
}
export const useTimer = () => useSyncExternalStore(subscribe, () => timer);

export const isTimed = (unit?: string) => !!unit && /^(min|mins|minutes?)$/i.test(unit.trim());

export function formatElapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

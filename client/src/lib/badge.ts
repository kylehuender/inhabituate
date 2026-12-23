import { useEffect } from "react";
import { useHabits } from "./useHabits";
import { dateKey, isDone, isMissedOn, isScheduled } from "./periods";

type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export const badgeSupported = () => typeof navigator !== "undefined" && "setAppBadge" in navigator;

/** Keep the app icon's badge at the number of daily habits left today (when turned on). */
export function useAppBadge() {
  const { habits, profile, skippedByType } = useHabits();
  const enabled = !!profile?.badgeEnabled;
  const today = dateKey(new Date());
  const left = skippedByType.daily.has(today)
    ? 0
    : habits.filter((h) => h.type === "daily" && !h.bonus && isScheduled(h, today) && !isDone(h, today) && !isMissedOn(h, today)).length;

  useEffect(() => {
    const nav = navigator as BadgeNavigator;
    if (!nav.setAppBadge) return;
    if (enabled && left > 0) nav.setAppBadge(left).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
  }, [enabled, left]);
}

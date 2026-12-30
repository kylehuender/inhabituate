// Data types shared across the app. Everything is stored on the device
// (see client/src/lib/localApi.ts) so these are plain TypeScript types.

export type HabitType = "daily" | "weekly" | "monthly" | "quarterly";

export type Category = {
  id: string;
  name: string;
  color: string;
  /** An optional emoji shown with the area's name. */
  emoji?: string | null;
  /** What this area is about ("Live intentionally rather than reactively"). */
  description?: string | null;
};

export type InsertCategory = Omit<Category, "id">;

export type Habit = {
  id: string;
  title: string;
  emoji: string;
  type: HabitType;
  categoryId: string | null;
  /** YYYY-MM-DD, the first day this habit counts toward grades */
  createdAt: string;
  /** Position in lists (lower first). */
  order?: number;
  /** Daily habits: the weekdays it's due, 1 = Monday … 7 = Sunday. Missing or empty = every day. */
  days?: number[] | null;
  /** Weekly habits: how many different days a week it should be done. Missing = once. */
  timesPerWeek?: number | null;
  /** Paused stretches (YYYY-MM-DD, inclusive). `to: null` means still paused. */
  pauses?: HabitPause[];
  /** Why this habit matters to you (shown when it's slipping). */
  why?: string | null;
  /** What you judge the habit on, shown under its title. */
  description?: string | null;
  /** Daily habits: when in the day it usually happens (groups Today into routines). */
  timeOfDay?: TimeOfDay | null;
  /** An amount to reach each period, e.g. 8 glasses a day, 20 minutes a day, or 2 times a week. */
  amount?: HabitAmount | null;
  /** Habit stacking: the habit this one follows ("after coffee, journal"). */
  after?: string | null;
  /** Periods (day/week/month keys) marked "not happening": counted as missed right away. */
  missedOn?: string[];
  /** Only possible when a situation comes up ("own a mistake when one occurs"). */
  situational?: boolean;
  /** Periods where a situational habit had no chance to happen: neither done nor missed. */
  noChance?: string[];
  /** Write-in habits: a question answered when checking it off ("What did you learn?"). */
  prompt?: string | null;
  /** Offer to open Day One with a new entry when checking it off. */
  dayOne?: boolean;
  /** Bonus habits earn credit but never lower your daily grade. */
  bonus?: boolean;
  /** Ask "how did you show up?" (1–7) when it's checked off. */
  rate?: boolean;
};

export type TimeOfDay = "morning" | "afternoon" | "evening";

/** `unit: "min"` habits get a timer. */
export type HabitAmount = { target: number; unit: string };

export type HabitPause = { from: string; to: string | null };

export type InsertHabit = Omit<Habit, "id" | "createdAt">;

export type HabitCompletion = {
  id: string;
  habitId: string;
  /** Day key (YYYY-MM-DD), week key or month key depending on habit type */
  date: string;
  completed: boolean;
  /** Amount habits: how much was done that day (completed once it reaches the target). */
  value?: number;
  /** Write-in habits: what you wrote. */
  text?: string;
  /** How you showed up, 1 (very poor) to 7 (excellent). */
  rating?: number;
};

export type SkippedPeriod = {
  id: string;
  dateKey: string;
  type: HabitType;
};

export type HabitWithCategory = Habit & {
  category?: Category | null;
};

export type HabitWithCompletions = HabitWithCategory & {
  completions: HabitCompletion[];
};

export type User = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  profileImageUrl: string | null;
  timezone: string | null;
  curveEnabled: boolean;
  curveValue: number;
  hasCompletedOnboarding: boolean;
  hasPassword: boolean;
  /** ISO time of the last backup the user downloaded. */
  lastBackupAt?: string | null;
  /** Don't remind about backups before this ISO time. */
  backupSnoozeUntil?: string | null;
  /** Show the number of habits left today on the app icon. */
  badgeEnabled?: boolean;
  /** YYYY-MM-DD the app was first opened. */
  startedAt?: string | null;
  /** The coach's memory: recap seen, weekly focus, dismissed tips, celebrated achievements. */
  coach?: {
    recapSeen?: string;
    focus?: { habitId: string; week: string } | null;
    dismissed?: Record<string, string>;
    seen?: string[];
    commitments?: { habitId: string; key: string; at: string }[];
    laterFor?: Record<string, string>;
  };
  /** Accent colour name (see lib/themes.ts). */
  accent?: string | null;
  /** Home Screen icon name (see lib/themes.ts). */
  appIcon?: string | null;
  /** Count "showed up" ratings as partial credit in grades. */
  ratingCredit?: boolean;
  /** Weekly focus area: rotate through areas, stick to one, or off. */
  focusArea?: { mode: "rotate" | "fixed" | "off"; categoryId?: string | null } | null;
  /** AI coach letters (the API key is kept separately and never backed up). */
  ai?: { enabled?: boolean; letters?: { week: string; text: string; at: string }[] } | null;
};

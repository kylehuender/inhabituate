// Data types shared across the app. Everything is stored on the device
// (see client/src/lib/localApi.ts) so these are plain TypeScript types.

export type HabitType = "daily" | "weekly" | "monthly";

export type Category = {
  id: string;
  name: string;
  color: string;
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
};

export type InsertHabit = Omit<Habit, "id" | "createdAt">;

export type HabitCompletion = {
  id: string;
  habitId: string;
  /** Day key (YYYY-MM-DD), week key or month key depending on habit type */
  date: string;
  completed: boolean;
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
};

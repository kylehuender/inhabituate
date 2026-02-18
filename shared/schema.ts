import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, date, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Re-export auth models
export * from "./models/auth";

// Enums
export const habitTypeEnum = pgEnum("habit_type", ["daily", "weekly", "monthly"]);

// Categories table
export const categories = pgTable("categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
});

export const categoriesRelations = relations(categories, ({ many }) => ({
  habits: many(habits),
}));

// Habits table
export const habits = pgTable("habits", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  title: text("title").notNull(),
  emoji: text("emoji").notNull(),
  type: habitTypeEnum("type").notNull(),
  categoryId: varchar("category_id"),
  createdAt: date("created_at").notNull().default(sql`CURRENT_DATE`),
});

export const habitsRelations = relations(habits, ({ one, many }) => ({
  category: one(categories, {
    fields: [habits.categoryId],
    references: [categories.id],
  }),
  completions: many(habitCompletions),
}));

// Habit completions table
export const habitCompletions = pgTable("habit_completions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  habitId: varchar("habit_id").notNull(),
  date: text("date").notNull(),
  completed: boolean("completed").notNull().default(false),
});

export const habitCompletionsRelations = relations(habitCompletions, ({ one }) => ({
  habit: one(habits, {
    fields: [habitCompletions.habitId],
    references: [habits.id],
  }),
}));

// Skipped periods table
export const skippedPeriods = pgTable("skipped_periods", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  dateKey: text("date_key").notNull(),
  type: habitTypeEnum("type").notNull(),
});

// Insert schemas
export const insertCategorySchema = createInsertSchema(categories).omit({
  id: true,
});

export const insertHabitSchema = createInsertSchema(habits).omit({
  id: true,
  createdAt: true,
});

export const insertHabitCompletionSchema = createInsertSchema(habitCompletions).omit({
  id: true,
});

export const insertSkippedPeriodSchema = createInsertSchema(skippedPeriods).omit({
  id: true,
});

// Types
export type InsertCategory = z.infer<typeof insertCategorySchema>;
export type Category = typeof categories.$inferSelect;

export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type Habit = typeof habits.$inferSelect;

export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;

export type InsertSkippedPeriod = z.infer<typeof insertSkippedPeriodSchema>;
export type SkippedPeriod = typeof skippedPeriods.$inferSelect;

// Extended types for frontend use
export type HabitWithCategory = Habit & {
  category?: Category | null;
};

export type HabitWithCompletions = HabitWithCategory & {
  completions: HabitCompletion[];
};

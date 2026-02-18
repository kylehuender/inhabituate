import {
  habits,
  categories,
  habitCompletions,
  skippedPeriods,
  type Habit,
  type InsertHabit,
  type Category,
  type InsertCategory,
  type HabitCompletion,
  type InsertHabitCompletion,
  type HabitWithCompletions,
  type SkippedPeriod,
} from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";

export interface IStorage {
  // Habits
  getHabitsByUser(userId: string): Promise<HabitWithCompletions[]>;
  getHabit(id: string): Promise<Habit | undefined>;
  createHabit(habit: InsertHabit): Promise<Habit>;
  updateHabit(id: string, habit: Partial<InsertHabit>): Promise<Habit>;
  deleteHabit(id: string): Promise<void>;

  // Categories
  getCategoriesByUser(userId: string): Promise<Category[]>;
  getCategory(id: string): Promise<Category | undefined>;
  createCategory(category: InsertCategory): Promise<Category>;
  updateCategory(id: string, category: Partial<InsertCategory>): Promise<Category>;
  deleteCategory(id: string): Promise<void>;

  // Habit Completions
  toggleCompletion(habitId: string, date: string, completed: boolean): Promise<HabitCompletion>;
  getCompletionsByHabit(habitId: string): Promise<HabitCompletion[]>;

  // Skipped Periods
  getSkippedPeriodsByUser(userId: string): Promise<SkippedPeriod[]>;
  toggleSkippedPeriod(userId: string, dateKey: string, type: string): Promise<{ skipped: boolean }>;
}

export class DatabaseStorage implements IStorage {
  // Habits
  async getHabitsByUser(userId: string): Promise<HabitWithCompletions[]> {
    const userHabits = await db
      .select()
      .from(habits)
      .where(eq(habits.userId, userId));

    const result: HabitWithCompletions[] = [];
    
    for (const habit of userHabits) {
      const completions = await db
        .select()
        .from(habitCompletions)
        .where(eq(habitCompletions.habitId, habit.id));
      
      const category = habit.categoryId
        ? await db.select().from(categories).where(eq(categories.id, habit.categoryId)).then(r => r[0])
        : null;

      result.push({
        ...habit,
        category,
        completions,
      });
    }

    return result;
  }

  async getHabit(id: string): Promise<Habit | undefined> {
    const [habit] = await db.select().from(habits).where(eq(habits.id, id));
    return habit;
  }

  async createHabit(habit: InsertHabit): Promise<Habit> {
    const [newHabit] = await db.insert(habits).values(habit).returning();
    return newHabit;
  }

  async updateHabit(id: string, habit: Partial<InsertHabit>): Promise<Habit> {
    const [updated] = await db
      .update(habits)
      .set(habit)
      .where(eq(habits.id, id))
      .returning();
    return updated;
  }

  async deleteHabit(id: string): Promise<void> {
    // Delete completions first
    await db.delete(habitCompletions).where(eq(habitCompletions.habitId, id));
    // Delete the habit
    await db.delete(habits).where(eq(habits.id, id));
  }

  // Categories
  async getCategoriesByUser(userId: string): Promise<Category[]> {
    return db.select().from(categories).where(eq(categories.userId, userId));
  }

  async getCategory(id: string): Promise<Category | undefined> {
    const [category] = await db.select().from(categories).where(eq(categories.id, id));
    return category;
  }

  async createCategory(category: InsertCategory): Promise<Category> {
    const [newCategory] = await db.insert(categories).values(category).returning();
    return newCategory;
  }

  async updateCategory(id: string, category: Partial<InsertCategory>): Promise<Category> {
    const [updated] = await db
      .update(categories)
      .set(category)
      .where(eq(categories.id, id))
      .returning();
    return updated;
  }

  async deleteCategory(id: string): Promise<void> {
    // Update habits to remove category reference
    await db
      .update(habits)
      .set({ categoryId: null })
      .where(eq(habits.categoryId, id));
    // Delete the category
    await db.delete(categories).where(eq(categories.id, id));
  }

  // Habit Completions
  async toggleCompletion(habitId: string, date: string, completed: boolean): Promise<HabitCompletion> {
    // Check if completion exists
    const [existing] = await db
      .select()
      .from(habitCompletions)
      .where(and(eq(habitCompletions.habitId, habitId), eq(habitCompletions.date, date)));

    if (existing) {
      // Update existing
      const [updated] = await db
        .update(habitCompletions)
        .set({ completed })
        .where(eq(habitCompletions.id, existing.id))
        .returning();
      return updated;
    } else {
      // Create new
      const [newCompletion] = await db
        .insert(habitCompletions)
        .values({ habitId, date, completed })
        .returning();
      return newCompletion;
    }
  }

  async getCompletionsByHabit(habitId: string): Promise<HabitCompletion[]> {
    return db
      .select()
      .from(habitCompletions)
      .where(eq(habitCompletions.habitId, habitId));
  }

  // Skipped Periods
  async getSkippedPeriodsByUser(userId: string): Promise<SkippedPeriod[]> {
    return db
      .select()
      .from(skippedPeriods)
      .where(eq(skippedPeriods.userId, userId));
  }

  async toggleSkippedPeriod(userId: string, dateKey: string, type: string): Promise<{ skipped: boolean }> {
    const [existing] = await db
      .select()
      .from(skippedPeriods)
      .where(and(
        eq(skippedPeriods.userId, userId),
        eq(skippedPeriods.dateKey, dateKey),
        eq(skippedPeriods.type, type as any)
      ));

    if (existing) {
      await db.delete(skippedPeriods).where(eq(skippedPeriods.id, existing.id));
      return { skipped: false };
    } else {
      await db.insert(skippedPeriods).values({ userId, dateKey, type: type as any });
      return { skipped: true };
    }
  }
}

export const storage = new DatabaseStorage();

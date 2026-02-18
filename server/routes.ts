import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, registerAuthRoutes, isAuthenticated as replitIsAuthenticated } from "./replit_integrations/auth";
import { setupLocalAuth } from "./localAuth";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";
import { insertHabitSchema, insertCategorySchema, insertHabitCompletionSchema } from "@shared/schema";
import { z } from "zod";
import { db } from "./db";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";

function isAuthenticated(req: any, res: Response, next: NextFunction) {
  if (req.session?.userId && req.session?.authProvider === "local") {
    return next();
  }
  return replitIsAuthenticated(req, res, next);
}

class AuthError extends Error {
  constructor(message: string, public statusCode: number = 401) {
    super(message);
    this.name = "AuthError";
  }
}

function getTodayInTimezone(timezone: string | null): string {
  const tz = timezone || 'America/Los_Angeles';
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(now);
}

async function getUserId(req: any): Promise<string> {
  if (req.session?.userId && req.session?.authProvider === "local") {
    return req.session.userId;
  }
  if (req.user?.claims) {
    if (!req.user.claims.sub) {
      console.error("Replit auth missing sub claim in getUserId:", req.user.claims);
      throw new AuthError("Internal authentication error - missing user identifier", 500);
    }
    return req.user.claims.sub;
  }
  throw new AuthError("Not authenticated", 401);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await setupAuth(app);
  registerAuthRoutes(app);
  setupLocalAuth(app);
  registerObjectStorageRoutes(app);

  app.get("/api/auth/user", async (req: any, res) => {
    try {
      if (req.session?.userId && req.session?.authProvider === "local") {
        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.id, req.session.userId))
          .limit(1);
        
        if (user) {
          const { password, ...userWithoutPassword } = user;
          return res.json({ ...userWithoutPassword, hasPassword: !!password });
        }
      }
      
      if (req.user?.claims) {
        const claims = req.user.claims;
        if (!claims.sub) {
          console.error("Replit auth missing sub claim:", claims);
          return res.status(500).json({ message: "Authentication error - missing user identifier" });
        }
        
        const replitUserId = claims.sub;
        
        const existingUsers = await db
          .select()
          .from(users)
          .where(eq(users.id, replitUserId))
          .limit(1);
        
        let user = existingUsers[0];
        
        if (!user) {
          const insertedUsers = await db
            .insert(users)
            .values({
              id: replitUserId,
              email: claims.email || null,
              firstName: claims.first_name || claims.given_name || null,
              lastName: claims.last_name || claims.family_name || null,
              profileImageUrl: claims.profile_image_url || claims.picture || null,
              timezone: "UTC",
              authProvider: "replit",
            })
            .returning();
          user = insertedUsers[0];
        } else {
          const updateData: any = {};
          if (!user.email && claims.email) updateData.email = claims.email;
          if (!user.firstName && (claims.first_name || claims.given_name)) {
            updateData.firstName = claims.first_name || claims.given_name;
          }
          if (!user.lastName && (claims.last_name || claims.family_name)) {
            updateData.lastName = claims.last_name || claims.family_name;
          }
          if (!user.profileImageUrl && (claims.profile_image_url || claims.picture)) {
            updateData.profileImageUrl = claims.profile_image_url || claims.picture;
          }
          if (!user.timezone) {
            updateData.timezone = "UTC";
          }
          
          if (Object.keys(updateData).length > 0) {
            const updatedUsers = await db
              .update(users)
              .set(updateData)
              .where(eq(users.id, replitUserId))
              .returning();
            user = updatedUsers[0];
          }
        }
        
        if (user) {
          const { password, ...userWithoutPassword } = user;
          return res.json({ ...userWithoutPassword, hasPassword: !!password });
        }
      }
      
      return res.status(401).json({ message: "Unauthorized" });
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  app.patch("/api/auth/profile", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { firstName, lastName, timezone, profileImageUrl, curveEnabled, curveValue, hasCompletedOnboarding } = req.body;
      
      const updateData: any = {};
      if (firstName !== undefined) updateData.firstName = firstName;
      if (lastName !== undefined) updateData.lastName = lastName;
      if (timezone !== undefined) updateData.timezone = timezone;
      if (profileImageUrl !== undefined) updateData.profileImageUrl = profileImageUrl;
      if (curveEnabled !== undefined) updateData.curveEnabled = curveEnabled;
      if (curveValue !== undefined) updateData.curveValue = curveValue;
      if (hasCompletedOnboarding !== undefined) updateData.hasCompletedOnboarding = hasCompletedOnboarding;

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ message: "No fields to update" });
      }

      const [updatedUser] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, userId))
        .returning();

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const { password, ...userWithoutPassword } = updatedUser;
      res.json({ ...userWithoutPassword, hasPassword: !!password });
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error updating profile:", error);
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  // Habits CRUD
  app.get("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const habits = await storage.getHabitsByUser(userId);
      res.json(habits);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error fetching habits:", error);
      res.status(500).json({ message: "Failed to fetch habits" });
    }
  });

  app.post("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const data = insertHabitSchema.parse({ ...req.body, userId });
      const habit = await storage.createHabit(data);
      res.status(201).json(habit);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid data", errors: error.errors });
      } else {
        console.error("Error creating habit:", error);
        res.status(500).json({ message: "Failed to create habit" });
      }
    }
  });

  app.patch("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { id } = req.params;
      
      const existing = await storage.getHabit(id);
      if (!existing) {
        return res.status(404).json({ message: "Habit not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const habit = await storage.updateHabit(id, req.body);
      res.json(habit);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error updating habit:", error);
      res.status(500).json({ message: "Failed to update habit" });
    }
  });

  app.delete("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { id } = req.params;
      
      const existing = await storage.getHabit(id);
      if (!existing) {
        return res.status(404).json({ message: "Habit not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      await storage.deleteHabit(id);
      res.status(204).send();
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error deleting habit:", error);
      res.status(500).json({ message: "Failed to delete habit" });
    }
  });

  // Categories CRUD
  app.get("/api/categories", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const categories = await storage.getCategoriesByUser(userId);
      res.json(categories);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error fetching categories:", error);
      res.status(500).json({ message: "Failed to fetch categories" });
    }
  });

  app.post("/api/categories", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const data = insertCategorySchema.parse({ ...req.body, userId });
      const category = await storage.createCategory(data);
      res.status(201).json(category);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid data", errors: error.errors });
      } else {
        console.error("Error creating category:", error);
        res.status(500).json({ message: "Failed to create category" });
      }
    }
  });

  app.patch("/api/categories/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { id } = req.params;
      
      const existing = await storage.getCategory(id);
      if (!existing) {
        return res.status(404).json({ message: "Category not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const category = await storage.updateCategory(id, req.body);
      res.json(category);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error updating category:", error);
      res.status(500).json({ message: "Failed to update category" });
    }
  });

  app.delete("/api/categories/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { id } = req.params;
      
      const existing = await storage.getCategory(id);
      if (!existing) {
        return res.status(404).json({ message: "Category not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      await storage.deleteCategory(id);
      res.status(204).send();
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error deleting category:", error);
      res.status(500).json({ message: "Failed to delete category" });
    }
  });

  // Skipped Periods
  app.get("/api/skipped-periods", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const skipped = await storage.getSkippedPeriodsByUser(userId);
      res.json(skipped);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error fetching skipped periods:", error);
      res.status(500).json({ message: "Failed to fetch skipped periods" });
    }
  });

  app.post("/api/skipped-periods/toggle", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { dateKey, type } = req.body;
      if (!dateKey || !type) {
        return res.status(400).json({ message: "dateKey and type are required" });
      }
      const result = await storage.toggleSkippedPeriod(userId, dateKey, type);
      res.json(result);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error toggling skipped period:", error);
      res.status(500).json({ message: "Failed to toggle skipped period" });
    }
  });

  // Habit Completions
  app.post("/api/completions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const { habitId, date, completed } = req.body;
      
      const habit = await storage.getHabit(habitId);
      if (!habit) {
        return res.status(404).json({ message: "Habit not found" });
      }
      if (habit.userId !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const completion = await storage.toggleCompletion(habitId, date, completed);
      res.json(completion);
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error toggling completion:", error);
      res.status(500).json({ message: "Failed to toggle completion" });
    }
  });

  // Stats endpoints
  app.get("/api/stats/overall", isAuthenticated, async (req: any, res) => {
    try {
      const userId = await getUserId(req);
      const habits = await storage.getHabitsByUser(userId);
      
      // Get year from query param, default to current year
      const selectedYear = parseInt(req.query.year as string) || new Date().getFullYear();
      
      // Get user settings for curve
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      
      if (habits.length === 0) {
        return res.json({ percentage: 0, totalCompleted: 0, totalHabits: 0 });
      }

      // Fetch skipped periods
      const userSkipped = await storage.getSkippedPeriodsByUser(userId);
      const skippedDailyKeys = new Set(userSkipped.filter(s => s.type === 'daily').map(s => s.dateKey));

      // Use user's timezone for today's date calculation
      const todayStr = getTodayInTimezone(user?.timezone || null);
      const [todayYear, todayMonth, todayDay] = todayStr.split('-').map(Number);
      const currentYear = todayYear;
      const isCurrentYear = selectedYear === currentYear;
      
      // Define year boundaries
      const yearStart = `${selectedYear}-01-01`;
      const yearEnd = `${selectedYear}-12-31`;
      
      // For past years, use Dec 31. For current year, use today. For future years, no data.
      const effectiveEndDate = isCurrentYear ? todayStr : (selectedYear < currentYear ? yearEnd : null);
      
      if (!effectiveEndDate || effectiveEndDate < yearStart) {
        return res.json({ percentage: 0, totalCompleted: 0, totalHabits: 0 });
      }

      // Helper to check if a date key belongs to the selected year
      const isInSelectedYear = (dateKey: string): boolean => {
        return dateKey.startsWith(`${selectedYear}`);
      };

      // Helper to get ISO week number
      const getWeekNumber = (date: Date): number => {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      };

      // Calculate periods within the selected year
      const calculateYearPeriods = (createdAt: string, type: string): number => {
        const created = new Date(createdAt);
        const yearStartDate = new Date(`${selectedYear}-01-01`);
        const effectiveStart = created > yearStartDate ? created : yearStartDate;
        const endDate = new Date(effectiveEndDate);
        
        if (effectiveStart > endDate) return 0;
        
        const diffTime = endDate.getTime() - effectiveStart.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
        
        if (type === "daily") {
          return Math.max(0, diffDays);
        } else if (type === "weekly") {
          // Count weeks in the year from effective start to end
          return Math.max(0, Math.ceil(diffDays / 7));
        } else {
          // Monthly - count months
          const startMonth = effectiveStart.getMonth();
          const startYear = effectiveStart.getFullYear();
          const endMonth = endDate.getMonth();
          const endYear = endDate.getFullYear();
          const monthsDiff = (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
          return Math.max(0, monthsDiff);
        }
      };

      // Filter to only daily habits
      const dailyHabits = habits.filter(h => h.type === "daily");
      
      if (dailyHabits.length === 0) {
        return res.json({ percentage: 0, totalCompleted: 0, totalHabits: habits.length });
      }

      // Build a map of daily percentages for each day that has occurred
      const dailyPercentages: Map<string, { completed: number; total: number }> = new Map();
      
      // Get all dates from year start to effective end date
      // Use local timezone constructors to avoid UTC parsing issues
      const startDate = new Date(selectedYear, 0, 1); // Jan 1 in local timezone
      const [endYear, endMonth, endDay] = effectiveEndDate.split('-').map(Number);
      const endDate = new Date(endYear, endMonth - 1, endDay); // End date in local timezone
      
      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        // Use local timezone for date key
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        
        // Skip dates that are marked as skipped
        if (skippedDailyKeys.has(dateKey)) continue;
        
        // Count how many daily habits existed on this day and how many were completed
        let completedCount = 0;
        let totalCount = 0;
        
        dailyHabits.forEach((habit) => {
          const createdAt = habit.createdAt || todayStr;
          // Parse habit creation date as local timezone
          const [hYear, hMonth, hDay] = createdAt.split('-').map(Number);
          const habitCreatedDate = new Date(hYear, hMonth - 1, hDay);
          
          // Only count this habit if it existed on this day
          if (habitCreatedDate <= d) {
            totalCount++;
            // Check if this habit was completed on this day
            const wasCompleted = habit.completions.some(
              (c) => c.date === dateKey && c.completed
            );
            if (wasCompleted) {
              completedCount++;
            }
          }
        });
        
        // Only track days where at least one habit existed
        if (totalCount > 0) {
          dailyPercentages.set(dateKey, { completed: completedCount, total: totalCount });
        }
      }
      
      // Calculate the average of all daily percentages
      let totalPercentageSum = 0;
      let dayCount = 0;
      let totalCompleted = 0;
      
      dailyPercentages.forEach(({ completed, total }) => {
        const dayPercentage = (completed / total) * 100;
        totalPercentageSum += dayPercentage;
        totalCompleted += completed;
        dayCount++;
      });
      
      let percentage = dayCount > 0 ? Math.round(totalPercentageSum / dayCount) : 0;

      // Apply curve if enabled
      if (user?.curveEnabled && user?.curveValue) {
        const multiplier = 1 + (user.curveValue / 100);
        percentage = Math.min(100, Math.max(0, Math.round(percentage * multiplier)));
      }

      res.json({
        percentage,
        totalCompleted,
        totalHabits: habits.length,
      });
    } catch (error: any) {
      if (error instanceof AuthError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("Error calculating stats:", error);
      res.status(500).json({ message: "Failed to calculate stats" });
    }
  });

  return httpServer;
}

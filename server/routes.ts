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
          const { password: _, ...userWithoutPassword } = user;
          return res.json(userWithoutPassword);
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
          const { password: _, ...userWithoutPassword } = user;
          return res.json(userWithoutPassword);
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
      const { firstName, lastName, timezone, profileImageUrl } = req.body;
      
      const updateData: any = {};
      if (firstName !== undefined) updateData.firstName = firstName;
      if (lastName !== undefined) updateData.lastName = lastName;
      if (timezone !== undefined) updateData.timezone = timezone;
      if (profileImageUrl !== undefined) updateData.profileImageUrl = profileImageUrl;

      const [updatedUser] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, userId))
        .returning();

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const { password: _, ...userWithoutPassword } = updatedUser;
      res.json(userWithoutPassword);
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
      
      if (habits.length === 0) {
        return res.json({ percentage: 0, totalCompleted: 0, totalHabits: 0 });
      }

      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];

      // Helper to calculate periods from createdAt to today
      const calculatePeriods = (createdAt: string, type: string): number => {
        const created = new Date(createdAt);
        const diffTime = today.getTime() - created.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1; // Include today
        
        if (type === "daily") {
          return Math.max(1, diffDays);
        } else if (type === "weekly") {
          return Math.max(1, Math.ceil(diffDays / 7));
        } else {
          // Monthly
          const monthsDiff = (today.getFullYear() - created.getFullYear()) * 12 + 
                            (today.getMonth() - created.getMonth()) + 1;
          return Math.max(1, monthsDiff);
        }
      };

      let totalCompleted = 0;
      let totalPossible = 0;

      habits.forEach((habit) => {
        const createdAt = habit.createdAt || todayStr;
        const expectedPeriods = calculatePeriods(createdAt, habit.type);
        
        // Count completions that are from createdAt to today (not future)
        const validCompletions = habit.completions.filter((c) => {
          return c.date >= createdAt && c.date <= todayStr && c.completed;
        });
        
        totalCompleted += validCompletions.length;
        totalPossible += expectedPeriods;
      });

      const percentage = totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;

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

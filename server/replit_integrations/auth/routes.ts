import type { Express } from "express";

// Register auth-specific routes
// Note: The /api/auth/user route is handled in the main routes.ts to support
// both Replit Auth and local email/password authentication
export function registerAuthRoutes(_app: Express): void {
  // Routes are registered in main routes.ts for unified auth handling
}

import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

// There are no accounts: the app belongs to whoever holds the phone.
// This returns the on-device profile (name, grade curve settings).
export function useAuth() {
  const { data: user, isLoading } = useQuery<User>({ queryKey: ["/api/auth/user"] });
  return { user, isLoading, isAuthenticated: true };
}

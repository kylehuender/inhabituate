import { useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Category, HabitType, HabitWithCompletions, SkippedPeriod, User } from "@shared/schema";

export type HabitInput = { title: string; emoji: string; type: string; categoryId: string | null };

function refreshStats() {
  queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === "/api/stats/overall" });
}

/** A light tap of feedback where the phone supports it (Android). */
export function haptic() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* ignore */
  }
}

/** All the app's data plus the actions that change it. */
export function useHabits() {
  const { toast } = useToast();
  const habitsQ = useQuery<HabitWithCompletions[]>({ queryKey: ["/api/habits"] });
  const categoriesQ = useQuery<Category[]>({ queryKey: ["/api/categories"] });
  const skippedQ = useQuery<SkippedPeriod[]>({ queryKey: ["/api/skipped-periods"] });
  const profileQ = useQuery<User>({ queryKey: ["/api/auth/user"] });

  const habits = habitsQ.data ?? [];
  const profile = profileQ.data;
  const curve = useMemo(
    () => ({ enabled: profile?.curveEnabled ?? false, value: profile?.curveValue ?? 0 }),
    [profile?.curveEnabled, profile?.curveValue],
  );

  const skippedByType = useMemo(() => {
    const m: Record<HabitType, Set<string>> = { daily: new Set(), weekly: new Set(), monthly: new Set() };
    for (const s of skippedQ.data ?? []) m[s.type]?.add(s.dateKey);
    return m;
  }, [skippedQ.data]);

  const toggle = useMutation({
    mutationFn: (v: { habitId: string; date: string; completed: boolean }) => apiRequest("POST", "/api/completions", v),
    onMutate: async ({ habitId, date, completed }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) =>
          h.id !== habitId
            ? h
            : {
                ...h,
                completions: completed
                  ? [...h.completions.filter((c) => c.date !== date), { id: `tmp-${date}`, habitId, date, completed: true }]
                  : h.completions.filter((c) => c.date !== date),
              },
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["/api/habits"], ctx.prev);
      toast({ title: "Couldn't save that", description: "Please try again.", variant: "destructive" });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  const toggleSkip = useMutation({
    mutationFn: (v: { dateKey: string; type: HabitType }) => apiRequest("POST", "/api/skipped-periods/toggle", v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/skipped-periods"] });
      refreshStats();
    },
  });

  const createHabit = useMutation({
    mutationFn: (data: HabitInput) => apiRequest("POST", "/api/habits", data),
    onSuccess: (_r, data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({ title: `${data.emoji} ${data.title}`, description: `Added to your ${data.type} habits.` });
    },
    onError: () => toast({ title: "Couldn't add habit", variant: "destructive" }),
  });

  const updateHabit = useMutation({
    mutationFn: ({ id, data }: { id: string; data: HabitInput }) => apiRequest("PATCH", `/api/habits/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({ title: "Habit updated" });
    },
    onError: () => toast({ title: "Couldn't update habit", variant: "destructive" }),
  });

  const deleteHabit = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/habits/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({ title: "Habit deleted" });
    },
    onError: () => toast({ title: "Couldn't delete habit", variant: "destructive" }),
  });

  return {
    isLoading: habitsQ.isLoading,
    habits,
    categories: categoriesQ.data ?? [],
    profile,
    curve,
    skippedByType,
    toggle: (habitId: string, date: string, completed: boolean) => toggle.mutate({ habitId, date, completed }),
    toggleSkip: (type: HabitType, dateKey: string) => toggleSkip.mutate({ type, dateKey }),
    createHabit,
    updateHabit,
    deleteHabit,
  };
}

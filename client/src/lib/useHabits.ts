import { createElement, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { dateKey, isDone, isScheduled, periodWord, setRatingCredit, tapChanges, wouldComplete } from "@/lib/periods";
import { askRating } from "@/lib/rating";
import { openAmount } from "@/lib/amount";
import { openWriteIn } from "@/lib/writeIn";
import type { Category, Habit, HabitCompletion, HabitType, HabitWithCompletions, SkippedPeriod, User } from "@shared/schema";

export type HabitInput = {
  title: string;
  emoji: string;
  type: string;
  categoryId: string | null;
  days?: number[] | null;
  timesPerWeek?: number | null;
  why?: string | null;
  timeOfDay?: string | null;
  amount?: { target: number; unit: string } | null;
  after?: string | null;
  situational?: boolean;
  prompt?: string | null;
  dayOne?: boolean;
  bonus?: boolean;
  rate?: boolean;
};

export type ImportPayload = {
  categories: { name: string; color: string; emoji?: string | null; description?: string | null }[];
  habits: (HabitInput & { category?: string | null })[];
};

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
  const notesQ = useQuery<Record<string, string>>({ queryKey: ["/api/notes"] });

  const habits = habitsQ.data ?? [];
  const profile = profileQ.data;
  // Partial credit for ratings is read by the grade math; it's part of `curve` so
  // anything memoized on the curve recomputes when the setting changes.
  setRatingCredit(!!profile?.ratingCredit);
  const curve = useMemo(
    () => ({ enabled: profile?.curveEnabled ?? false, value: profile?.curveValue ?? 0, ratingCredit: !!profile?.ratingCredit }),
    [profile?.curveEnabled, profile?.curveValue, profile?.ratingCredit],
  );

  const skippedByType = useMemo(() => {
    const m: Record<HabitType, Set<string>> = { daily: new Set(), weekly: new Set(), monthly: new Set(), quarterly: new Set() };
    for (const s of skippedQ.data ?? []) m[s.type]?.add(s.dateKey);
    return m;
  }, [skippedQ.data]);

  // Add and remove check-offs for one habit (optimistic, so taps feel instant).
  const setMarks = useMutation({
    mutationFn: (v: { habitId: string; add: string[]; remove: string[] }) => apiRequest("POST", "/api/completions/batch", v),
    onMutate: async ({ habitId, add, remove }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      const drop = new Set([...add, ...remove]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) =>
          h.id !== habitId
            ? h
            : {
                ...h,
                completions: [
                  ...h.completions.filter((c) => !drop.has(c.date)),
                  ...add.map((date) => ({ id: `tmp-${date}`, habitId, date, completed: true })),
                ],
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

  // Amount habits: set how much was done on a day.
  const setValue = useMutation({
    mutationFn: (v: { habitId: string; date: string; value: number }) => apiRequest("POST", "/api/completions/value", v),
    onMutate: async ({ habitId, date, value }) => {
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) => {
          if (h.id !== habitId) return h;
          const rest = h.completions.filter((c) => c.date !== date);
          const target = h.amount?.target ?? 1;
          const old = h.completions.find((c) => c.date === date);
          return { ...h, completions: value > 0 ? [...rest, { ...old, id: `tmp-${date}`, habitId, date, value, completed: value >= target }] : rest };
        }),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  /** Habit stacking: after finishing a habit today, offer the one that follows it. */
  const offerNext = (habit: HabitWithCompletions, key: string) => {
    if (habit.type !== "daily" || key !== dateKey(new Date())) return;
    const next = habits.find((h) => h.after === habit.id && h.type === "daily" && isScheduled(h, key) && !isDone(h, key));
    if (!next) return;
    toast({
      title: `Next up: ${next.emoji} ${next.title}`,
      description: `You stacked it after ${habit.title}.`,
      action: createElement(
        ToastAction,
        {
          altText: `Mark ${next.title} done`,
          onClick: () => doTap(next, key),
          "data-testid": "button-next-up",
        } as any,
        next.amount ? "Open" : "Done",
      ) as any,
    });
  };

  const doTap = (habit: HabitWithCompletions, key: string) => {
    if (habit.amount) {
      openAmount(habit.id, key);
      return;
    }
    if (habit.prompt || habit.dayOne) {
      // Rated too: check it off and rate first, then write (the rating bar opens the sheet).
      if (habit.rate && !isDone(habit, key)) {
        const ch = tapChanges(habit, key);
        setMarks.mutate({ habitId: habit.id, ...ch });
        window.setTimeout(() => askRating(habit.id, key, true), 420);
        return;
      }
      openWriteIn(habit.id, key);
      return;
    }
    const ch = tapChanges(habit, key);
    if (!ch.add.length && !ch.remove.length) return;
    const completes = wouldComplete(habit, key);
    setMarks.mutate({ habitId: habit.id, ...ch });
    if (completes) afterDone(habit, key);
  };

  /** Just finished a habit: ask how it went (rated habits), else offer the next stacked one. */
  const afterDone = (habit: HabitWithCompletions, key: string) => {
    if (habit.rate) window.setTimeout(() => askRating(habit.id, key), 420);
    else offerNext(habit, key);
  };

  // How you showed up (1–7) on a done period.
  const rate = useMutation({
    mutationFn: (v: { habitId: string; date: string; rating: number | null }) => apiRequest("POST", "/api/completions/rating", v),
    onMutate: async ({ habitId, date, rating }) => {
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) =>
          h.id !== habitId
            ? h
            : {
                ...h,
                completions: h.completions.map((c) => {
                  if (c.date !== date) return c;
                  const { rating: _r, ...rest } = c;
                  return rating ? { ...rest, rating } : rest;
                }),
              },
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  // Mark one habit as not happening this period ("had a drink on a no-alcohol day").
  // It leaves the checklist and counts as a miss straight away. Undo-able.
  const miss = useMutation({
    mutationFn: (v: { habitId: string; key: string; missed: boolean }) => apiRequest("POST", "/api/habits/miss", v),
    onMutate: async ({ habitId, key, missed }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) => {
          if (h.id !== habitId) return h;
          const set = new Set(h.missedOn ?? []);
          if (missed) set.add(key);
          else set.delete(key);
          return {
            ...h,
            missedOn: Array.from(set).sort(),
            completions: missed ? h.completions.filter((c) => c.date !== key) : h.completions,
          };
        }),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  const markMissed = (habit: HabitWithCompletions, key: string, missed = true) => {
    miss.mutate({ habitId: habit.id, key, missed });
    if (!missed) return;
    const when = periodWord(habit.type, key);
    toast({
      title: `${habit.emoji} ${habit.title}: hidden ${when}`,
      description: "Counted as missed. Tomorrow's a fresh start.",
      duration: 5000,
      action: createElement(
        ToastAction,
        { altText: "Undo", onClick: () => miss.mutate({ habitId: habit.id, key, missed: false }), "data-testid": "button-undo-miss" } as any,
        "Undo",
      ) as any,
    });
  };

  // Write-in habits: check off with what you wrote.
  const setText = useMutation({
    mutationFn: (v: { habitId: string; date: string; text: string }) => apiRequest("POST", "/api/completions/text", v),
    onMutate: async ({ habitId, date, text }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) =>
          h.id !== habitId
            ? h
            : (() => {
                const old = h.completions.find((c) => c.date === date);
                const { text: _t, ...keep } = old ?? ({} as Partial<HabitCompletion>);
                const completed = h.amount ? (old?.value ?? 0) >= h.amount.target : true;
                return { ...h, completions: [...h.completions.filter((c) => c.date !== date), { ...keep, id: `tmp-${date}`, habitId, date, completed, ...(text.trim() ? { text: text.trim() } : {}) }] };
              })(),
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  // Situational habits: "didn't come up" makes the period neutral (not done, not missed).
  const noChance = useMutation({
    mutationFn: (v: { habitId: string; key: string; on: boolean }) => apiRequest("POST", "/api/habits/nochance", v),
    onMutate: async ({ habitId, key, on }) => {
      haptic();
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], (old) =>
        old?.map((h) => {
          if (h.id !== habitId) return h;
          const set = new Set(h.noChance ?? []);
          if (on) set.add(key);
          else set.delete(key);
          return { ...h, noChance: Array.from(set).sort(), completions: on ? h.completions.filter((c) => c.date !== key) : h.completions };
        }),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  const markNoChance = (habit: HabitWithCompletions, key: string, on = true) => {
    noChance.mutate({ habitId: habit.id, key, on });
    if (!on) return;
    toast({
      title: `${habit.emoji} ${habit.title}: skipped ${periodWord(habit.type, key)}`,
      description: "It won't count for or against you.",
      duration: 5000,
      action: createElement(
        ToastAction,
        { altText: "Undo", onClick: () => noChance.mutate({ habitId: habit.id, key, on: false }), "data-testid": "button-undo-nochance" } as any,
        "Undo",
      ) as any,
    });
  };

  const importHabits = useMutation({
    mutationFn: async (payload: ImportPayload) => (await apiRequest("POST", "/api/habits/import", payload)).json() as Promise<{ added: number; categories: number }>,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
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

  const restoreHabit = useMutation({
    mutationFn: (removed: { habit: Habit; completions: HabitCompletion[] }) => apiRequest("POST", "/api/habits/restore", removed),
    onSuccess: (_r, removed) => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({ title: `${removed.habit.emoji} ${removed.habit.title} is back` });
    },
  });

  const deleteHabit = useMutation({
    mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/habits/${id}`)).json() as Promise<{ habit: Habit; completions: HabitCompletion[] }>,
    onSuccess: (removed) => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({
        title: "Habit deleted",
        description: `${removed.habit.emoji} ${removed.habit.title}`,
        duration: 6000,
        action: createElement(
          ToastAction,
          { altText: "Undo delete", onClick: () => restoreHabit.mutate(removed), "data-testid": "button-undo-delete" } as any,
          "Undo",
        ) as any,
      });
    },
    onError: () => toast({ title: "Couldn't delete habit", variant: "destructive" }),
  });

  /** Change a few fields of a habit (used by the coach's one-tap suggestions). */
  const patchHabit = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => apiRequest("PATCH", `/api/habits/${id}`, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
      toast({ title: "Schedule updated", description: "Fresh start. You've got this." });
    },
  });

  const setPauses = useMutation({
    mutationFn: ({ id, pauses }: { id: string; pauses: Habit["pauses"] }) => apiRequest("PATCH", `/api/habits/${id}`, { pauses }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      refreshStats();
    },
  });

  /** Pause from today, or resume (the pause ends yesterday; a same-day pause is dropped). */
  const pauseHabit = (habit: HabitWithCompletions, pause: boolean) => {
    const today = dateKey(new Date());
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = dateKey(y);
    const pauses = [...(habit.pauses ?? [])];
    if (pause) {
      pauses.push({ from: today, to: null });
    } else {
      for (let i = pauses.length - 1; i >= 0; i--) {
        const p = pauses[i];
        if (p.to === null || p.to >= today) {
          if (p.from >= today) pauses.splice(i, 1);
          else pauses[i] = { ...p, to: yesterday };
        }
      }
    }
    setPauses.mutate(
      { id: habit.id, pauses },
      {
        onSuccess: () =>
          toast({
            title: pause ? `${habit.emoji} ${habit.title} paused` : `${habit.emoji} ${habit.title} resumed`,
            description: pause ? "It won't count toward your grades until you resume it." : "It counts toward your grades again from today.",
          }),
      },
    );
  };

  const setNote = useMutation({
    mutationFn: (v: { date: string; text: string }) => apiRequest("PUT", "/api/notes", v),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/notes"] }),
    onError: () => toast({ title: "Couldn't save the note", variant: "destructive" }),
  });

  const reorder = useMutation({
    mutationFn: (ids: string[]) => apiRequest("POST", "/api/habits/reorder", { ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      const prev = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      if (prev) {
        const pos = new Map(ids.map((x, i) => [x, i]));
        const listed = prev.filter((h) => pos.has(h.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
        let li = 0;
        queryClient.setQueryData(["/api/habits"], prev.map((h) => (pos.has(h.id) ? listed[li++] : h)));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && queryClient.setQueryData(["/api/habits"], ctx.prev),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/habits"] }),
  });

  return {
    isLoading: habitsQ.isLoading,
    habits,
    categories: categoriesQ.data ?? [],
    profile,
    curve,
    skippedByType,
    /** Set one check-off on or off. */
    toggle: (habitId: string, date: string, completed: boolean) =>
      setMarks.mutate({ habitId, add: completed ? [date] : [], remove: completed ? [] : [date] }),
    /** What tapping a habit does for a period (handles "N times a week"). */
    tap: doTap,
    /** Amount habits: set the day's amount (and offer the next stacked habit when it hits the target). */
    setAmount: (habit: HabitWithCompletions, key: string, value: number) => {
      const was = isDone(habit, key);
      setValue.mutate({ habitId: habit.id, date: key, value });
      if (!was && habit.amount && value >= habit.amount.target) {
        if (habit.prompt || habit.dayOne) {
          // Rate first if that's on too; the rating card opens the write-in after.
          if (habit.rate) window.setTimeout(() => askRating(habit.id, key, true), 420);
          else window.setTimeout(() => openWriteIn(habit.id, key), 420);
        } else afterDone(habit, key);
      }
    },
    toggleSkip: (type: HabitType, dateKey: string) => toggleSkip.mutate({ type, dateKey }),
    createHabit,
    updateHabit,
    deleteHabit,
    pauseHabit,
    patchHabit,
    markMissed,
    markNoChance,
    /** Write-in habits: check off with an answer. */
    saveText: (habit: HabitWithCompletions, key: string, text: string) => {
      const was = isDone(habit, key);
      const hadText = !!habit.completions.find((c) => c.date === key)?.text;
      setText.mutate({ habitId: habit.id, date: key, text });
      if (!was) afterDone(habit, key);
      // Rated first, now written: the habit's finished, so offer the next stacked one.
      // (Amount habits are done before the write-in too.)
      else if ((habit.rate || habit.amount) && !hadText) offerNext(habit, key);
    },
    importHabits,
    /** Set how you showed up (1–7), or null to clear. Then offer the next stacked habit. */
    rateHabit: (habit: HabitWithCompletions, key: string, rating: number | null, offer = false) => {
      rate.mutate({ habitId: habit.id, date: key, rating });
      if (offer) offerNext(habit, key);
    },
    reorder,
    notes: notesQ.data ?? {},
    setNote,
  };
}

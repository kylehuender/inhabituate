import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { CircularGradeChart } from "@/components/circular-grade-chart";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useYear } from "@/components/year-provider";
import {
  formatDateKey,
  calculatePercentage,
  getWeekNumber,
  getMonthName,
  applyCurve,
  calculateGrade,
} from "@/lib/gradeUtils";
import type { User } from "@shared/models/auth";
import { ArrowLeft, Edit2, Trash2, Check, X, SkipForward } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { HabitWithCompletions, Category, SkippedPeriod } from "@shared/schema";

interface HabitDetailPageProps {
  habitId: string;
}

export default function HabitDetailPage({ habitId }: HabitDetailPageProps) {
  const { toast } = useToast();
  const { selectedYear } = useYear();
  const [, navigate] = useLocation();
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const today = new Date();
  const currentYear = today.getFullYear();
  const isCurrentYear = selectedYear === currentYear;
  const todayKey = formatDateKey(today);

  const { data: userProfile } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const curveEnabled = userProfile?.curveEnabled ?? false;
  const curveValue = userProfile?.curveValue ?? 0;

  const { data: habits, isLoading } = useQuery<HabitWithCompletions[]>({
    queryKey: ["/api/habits"],
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: skippedPeriods = [] } = useQuery<SkippedPeriod[]>({
    queryKey: ["/api/skipped-periods"],
  });

  const habit = useMemo(() => habits?.find(h => h.id === habitId), [habits, habitId]);
  const category = useMemo(() => categories.find(c => c.id === habit?.categoryId), [categories, habit]);

  const skippedKeysSet = useMemo(() => {
    if (!habit) return new Set<string>();
    return new Set(skippedPeriods.filter(s => s.type === habit.type).map(s => s.dateKey));
  }, [skippedPeriods, habit]);

  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { title: string; emoji: string; type: string; categoryId: string | null } }) => {
      return apiRequest("PATCH", `/api/habits/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      setIsEditing(false);
      toast({ title: "Success", description: "Habit updated" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update habit", variant: "destructive" });
    },
  });

  const deleteHabitMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/habits/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] === "/api/stats/overall" });
      toast({ title: "Success", description: "Habit deleted" });
      navigate("/");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete habit", variant: "destructive" });
    },
  });

  const toggleCompletionMutation = useMutation({
    mutationFn: async ({ habitId, date, completed }: { habitId: string; date: string; completed: boolean }) => {
      return apiRequest("POST", "/api/completions", { habitId, date, completed });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] === "/api/stats/overall" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update", variant: "destructive" });
    },
  });

  const allPeriodKeys = useMemo(() => {
    if (!habit) return [];
    const keys: string[] = [];
    const type = habit.type;

    if (type === "daily") {
      const yearStart = new Date(selectedYear, 0, 1);
      let endDate: Date;
      if (selectedYear < currentYear) {
        endDate = new Date(selectedYear, 11, 31);
      } else if (selectedYear === currentYear) {
        endDate = new Date(today);
      } else {
        return keys;
      }
      for (let d = new Date(yearStart); d <= endDate; d.setDate(d.getDate() + 1)) {
        keys.push(formatDateKey(new Date(d)));
      }
    } else if (type === "weekly") {
      let endWeek: number;
      if (selectedYear < currentYear) {
        endWeek = 52;
      } else if (selectedYear === currentYear) {
        endWeek = getWeekNumber(today);
      } else {
        return keys;
      }
      for (let w = 1; w <= endWeek; w++) {
        keys.push(`${selectedYear}-W${w.toString().padStart(2, "0")}`);
      }
    } else {
      let endMonth: number;
      if (selectedYear < currentYear) {
        endMonth = 12;
      } else if (selectedYear === currentYear) {
        endMonth = today.getMonth() + 1;
      } else {
        return keys;
      }
      for (let m = 1; m <= endMonth; m++) {
        keys.push(`${selectedYear}-${m.toString().padStart(2, "0")}`);
      }
    }
    return keys;
  }, [habit, selectedYear, currentYear, today]);

  const habitCreatedKey = useMemo(() => {
    if (!habit) return "";
    const createdAt = habit.createdAt || todayKey;
    if (habit.type === "daily") return createdAt;
    if (habit.type === "weekly") {
      const d = new Date(createdAt);
      return `${d.getFullYear()}-W${getWeekNumber(d).toString().padStart(2, "0")}`;
    }
    const d = new Date(createdAt);
    return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}`;
  }, [habit, todayKey]);

  const validPeriodKeys = useMemo(() => {
    return allPeriodKeys.filter(key => key >= habitCreatedKey && !skippedKeysSet.has(key));
  }, [allPeriodKeys, habitCreatedKey, skippedKeysSet]);

  const completionMap = useMemo(() => {
    if (!habit) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    habit.completions.forEach(c => map.set(c.date, c.completed));
    return map;
  }, [habit]);

  const stats = useMemo(() => {
    const completed = validPeriodKeys.filter(key => completionMap.get(key) === true).length;
    const total = validPeriodKeys.length;
    return { completed, total };
  }, [validPeriodKeys, completionMap]);

  const rawPercentage = calculatePercentage(stats.completed, stats.total);
  const percentage = applyCurve(rawPercentage, curveEnabled, curveValue);

  const history = useMemo(() => {
    if (!habit) return [];
    return allPeriodKeys
      .filter(key => key >= habitCreatedKey)
      .reverse()
      .map(key => {
        const isSkipped = skippedKeysSet.has(key);
        const isCompleted = completionMap.get(key) === true;
        return { key, isCompleted, isSkipped };
      });
  }, [allPeriodKeys, habitCreatedKey, completionMap, skippedKeysSet, habit]);

  const missedPeriods = useMemo(() => {
    return history.filter(h => !h.isCompleted && !h.isSkipped);
  }, [history]);

  const formatPeriodLabel = (key: string): string => {
    if (!habit) return key;
    if (habit.type === "daily") {
      const [y, m, d] = key.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    }
    if (habit.type === "weekly") {
      return `Week ${key.split("-W")[1]}, ${key.split("-W")[0]}`;
    }
    const [y, m] = key.split("-").map(Number);
    return `${getMonthName(m - 1)} ${y}`;
  };

  if (isLoading) {
    return (
      <div className="h-full overflow-auto p-6">
        <Skeleton className="h-8 w-48 mb-4" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!habit) {
    return (
      <div className="h-full overflow-auto p-6">
        <Button variant="ghost" onClick={() => navigate("/")} data-testid="button-back">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back
        </Button>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Habit not found.</p>
        </div>
      </div>
    );
  }

  const backPath = habit.type === "daily" ? "/daily" : habit.type === "weekly" ? "/weekly" : "/monthly";

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <Button variant="ghost" onClick={() => navigate(backPath)} className="mb-4" data-testid="button-back">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to {habit.type} habits
        </Button>

        <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{habit.emoji}</span>
            <div>
              <h1 className="text-2xl font-semibold" data-testid="text-habit-title">{habit.title}</h1>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="secondary" className="text-xs capitalize">{habit.type}</Badge>
                {category && (
                  <div className="flex items-center gap-1">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: category.color }} />
                    <span className="text-sm text-muted-foreground">{category.name}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsEditing(true)} data-testid="button-edit-habit">
              <Edit2 className="h-4 w-4 mr-1" /> Edit
            </Button>
            <Button variant="outline" size="sm" className="text-destructive" onClick={() => setShowDeleteConfirm(true)} data-testid="button-delete-habit">
              <Trash2 className="h-4 w-4 mr-1" /> Delete
            </Button>
          </div>
        </div>

        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex flex-col items-center">
              <p className="text-sm text-muted-foreground mb-4">Overall Grade ({selectedYear})</p>
              <CircularGradeChart percentage={percentage} size={160} />
              <p className="mt-3 text-sm text-muted-foreground">
                {stats.completed} of {stats.total} {habit.type === "daily" ? "days" : habit.type === "weekly" ? "weeks" : "months"} completed
              </p>
            </div>
          </CardContent>
        </Card>

        {missedPeriods.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Missed ({missedPeriods.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-48 overflow-y-auto space-y-1">
                {missedPeriods.slice(0, 50).map(p => (
                  <div
                    key={p.key}
                    className="flex items-center justify-between py-1.5 px-2 rounded hover-elevate cursor-pointer"
                    onClick={() => toggleCompletionMutation.mutate({ habitId: habit.id, date: p.key, completed: true })}
                    data-testid={`missed-period-${p.key}`}
                  >
                    <span className="text-sm">{formatPeriodLabel(p.key)}</span>
                    <X className="h-4 w-4 text-destructive" />
                  </div>
                ))}
                {missedPeriods.length > 50 && (
                  <p className="text-xs text-muted-foreground text-center pt-2">...and {missedPeriods.length - 50} more</p>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Full History ({selectedYear})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-h-96 overflow-y-auto space-y-1">
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No data for this year.</p>
              ) : (
                history.map(entry => (
                  <div
                    key={entry.key}
                    className={`flex items-center justify-between py-1.5 px-2 rounded ${entry.isSkipped ? "opacity-40" : "hover-elevate cursor-pointer"}`}
                    onClick={!entry.isSkipped ? () => toggleCompletionMutation.mutate({ habitId: habit.id, date: entry.key, completed: !entry.isCompleted }) : undefined}
                    data-testid={`history-${entry.key}`}
                  >
                    <span className="text-sm">{formatPeriodLabel(entry.key)}</span>
                    {entry.isSkipped ? (
                      <SkipForward className="h-4 w-4 text-muted-foreground" />
                    ) : entry.isCompleted ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <X className="h-4 w-4 text-destructive" />
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <HabitFormDialog
          open={isEditing}
          onOpenChange={setIsEditing}
          onSubmit={(data) => updateHabitMutation.mutate({ id: habit.id, data })}
          categories={categories}
          habit={habit}
          isLoading={updateHabitMutation.isPending}
        />

        <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Habit</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete &quot;{habit.title}&quot;? This action cannot be undone and all completion history will be lost.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteHabitMutation.mutate(habit.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

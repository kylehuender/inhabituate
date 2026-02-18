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
} from "@/lib/gradeUtils";
import type { User } from "@shared/models/auth";
import { ArrowLeft, Edit2, Trash2, Check, SkipForward, ChevronLeft, ChevronRight } from "lucide-react";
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

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function DailyCalendarView({
  selectedYear,
  completionMap,
  skippedKeysSet,
  habitCreatedKey,
  todayKey,
  onToggle,
}: {
  selectedYear: number;
  completionMap: Map<string, boolean>;
  skippedKeysSet: Set<string>;
  habitCreatedKey: string;
  todayKey: string;
  onToggle: (dateKey: string, completed: boolean) => void;
}) {
  const [viewMonth, setViewMonth] = useState(() => {
    const today = new Date();
    if (selectedYear === today.getFullYear()) return today.getMonth();
    return 11;
  });

  const monthData = useMemo(() => {
    const firstDay = new Date(selectedYear, viewMonth, 1);
    const lastDay = new Date(selectedYear, viewMonth + 1, 0);
    const startDow = firstDay.getDay();
    const daysInMonth = lastDay.getDate();

    const cells: { day: number | null; key: string; isCompleted: boolean; isSkipped: boolean; isBeforeCreation: boolean; isFuture: boolean }[] = [];

    for (let i = 0; i < startDow; i++) {
      cells.push({ day: null, key: "", isCompleted: false, isSkipped: false, isBeforeCreation: false, isFuture: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(selectedYear, viewMonth, d);
      const key = formatDateKey(date);
      const isCompleted = completionMap.get(key) === true;
      const isSkipped = skippedKeysSet.has(key);
      const isBeforeCreation = key < habitCreatedKey;
      const isFuture = key > todayKey;
      cells.push({ day: d, key, isCompleted, isSkipped, isBeforeCreation, isFuture });
    }

    return cells;
  }, [selectedYear, viewMonth, completionMap, skippedKeysSet, habitCreatedKey, todayKey]);

  const canGoPrev = viewMonth > 0;
  const canGoNext = viewMonth < 11;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="icon" onClick={() => setViewMonth(m => m - 1)} disabled={!canGoPrev} data-testid="button-prev-month">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-semibold" data-testid="text-calendar-month">
          {MONTH_NAMES_FULL[viewMonth]} {selectedYear}
        </span>
        <Button variant="ghost" size="icon" onClick={() => setViewMonth(m => m + 1)} disabled={!canGoNext} data-testid="button-next-month">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map(d => (
          <div key={d} className="text-center text-xs text-muted-foreground font-medium py-1">{d}</div>
        ))}
        {monthData.map((cell, i) => {
          if (cell.day === null) {
            return <div key={`empty-${i}`} />;
          }
          const isActive = !cell.isBeforeCreation && !cell.isFuture && !cell.isSkipped;
          const isToday = cell.key === todayKey;
          return (
            <div
              key={cell.key}
              className={`relative flex flex-col items-center justify-center aspect-square rounded-md ${
                isActive ? "cursor-pointer hover-elevate" : ""
              } ${cell.isBeforeCreation || cell.isFuture ? "opacity-25" : ""} ${cell.isSkipped ? "opacity-40" : ""}`}
              onClick={isActive ? () => onToggle(cell.key, !cell.isCompleted) : undefined}
              data-testid={`calendar-day-${cell.key}`}
            >
              <div className={`text-[11px] mb-0.5 ${isToday ? "font-bold" : "text-muted-foreground"}`}>
                {cell.day}
              </div>
              {cell.isSkipped ? (
                <SkipForward className="h-4 w-4 text-muted-foreground" />
              ) : cell.isCompleted ? (
                <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center">
                  <Check className="h-3.5 w-3.5 text-white" />
                </div>
              ) : !cell.isBeforeCreation && !cell.isFuture ? (
                <div className="w-6 h-6 rounded-full border-2 border-muted-foreground/30" />
              ) : (
                <div className="w-6 h-6" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeeklyGridView({
  selectedYear,
  completionMap,
  skippedKeysSet,
  habitCreatedKey,
  todayWeekKey,
  onToggle,
}: {
  selectedYear: number;
  completionMap: Map<string, boolean>;
  skippedKeysSet: Set<string>;
  habitCreatedKey: string;
  todayWeekKey: string;
  onToggle: (weekKey: string, completed: boolean) => void;
}) {
  const weeks = useMemo(() => {
    const result: { key: string; week: number; isCompleted: boolean; isSkipped: boolean; isBeforeCreation: boolean; isFuture: boolean }[] = [];
    for (let w = 1; w <= 52; w++) {
      const key = `${selectedYear}-W${w.toString().padStart(2, "0")}`;
      const isCompleted = completionMap.get(key) === true;
      const isSkipped = skippedKeysSet.has(key);
      const isBeforeCreation = key < habitCreatedKey;
      const isFuture = key > todayWeekKey;
      result.push({ key, week: w, isCompleted, isSkipped, isBeforeCreation, isFuture });
    }
    return result;
  }, [selectedYear, completionMap, skippedKeysSet, habitCreatedKey, todayWeekKey]);

  return (
    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
      {weeks.map(w => {
        const isActive = !w.isBeforeCreation && !w.isFuture && !w.isSkipped;
        const isCurrent = w.key === todayWeekKey;
        return (
          <div
            key={w.key}
            className={`flex flex-col items-center p-2 rounded-md ${
              isActive ? "cursor-pointer hover-elevate" : ""
            } ${w.isBeforeCreation || w.isFuture ? "opacity-25" : ""} ${w.isSkipped ? "opacity-40" : ""} ${isCurrent ? "ring-1 ring-primary" : ""}`}
            onClick={isActive ? () => onToggle(w.key, !w.isCompleted) : undefined}
            data-testid={`week-cell-${w.key}`}
          >
            <div className="text-[11px] text-muted-foreground mb-1">W{w.week}</div>
            {w.isSkipped ? (
              <SkipForward className="h-5 w-5 text-muted-foreground" />
            ) : w.isCompleted ? (
              <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check className="h-4 w-4 text-white" />
              </div>
            ) : !w.isBeforeCreation && !w.isFuture ? (
              <div className="w-7 h-7 rounded-full border-2 border-muted-foreground/30" />
            ) : (
              <div className="w-7 h-7" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function MonthlyGridView({
  selectedYear,
  completionMap,
  skippedKeysSet,
  habitCreatedKey,
  todayMonthKey,
  onToggle,
}: {
  selectedYear: number;
  completionMap: Map<string, boolean>;
  skippedKeysSet: Set<string>;
  habitCreatedKey: string;
  todayMonthKey: string;
  onToggle: (monthKey: string, completed: boolean) => void;
}) {
  const months = useMemo(() => {
    const result: { key: string; month: number; name: string; isCompleted: boolean; isSkipped: boolean; isBeforeCreation: boolean; isFuture: boolean }[] = [];
    for (let m = 1; m <= 12; m++) {
      const key = `${selectedYear}-${m.toString().padStart(2, "0")}`;
      const isCompleted = completionMap.get(key) === true;
      const isSkipped = skippedKeysSet.has(key);
      const isBeforeCreation = key < habitCreatedKey;
      const isFuture = key > todayMonthKey;
      result.push({ key, month: m, name: getMonthName(m - 1), isCompleted, isSkipped, isBeforeCreation, isFuture });
    }
    return result;
  }, [selectedYear, completionMap, skippedKeysSet, habitCreatedKey, todayMonthKey]);

  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
      {months.map(m => {
        const isActive = !m.isBeforeCreation && !m.isFuture && !m.isSkipped;
        const isCurrent = m.key === todayMonthKey;
        return (
          <div
            key={m.key}
            className={`flex flex-col items-center p-3 rounded-md ${
              isActive ? "cursor-pointer hover-elevate" : ""
            } ${m.isBeforeCreation || m.isFuture ? "opacity-25" : ""} ${m.isSkipped ? "opacity-40" : ""} ${isCurrent ? "ring-1 ring-primary" : ""}`}
            onClick={isActive ? () => onToggle(m.key, !m.isCompleted) : undefined}
            data-testid={`month-cell-${m.key}`}
          >
            <div className="text-xs text-muted-foreground mb-2">{m.name}</div>
            {m.isSkipped ? (
              <SkipForward className="h-6 w-6 text-muted-foreground" />
            ) : m.isCompleted ? (
              <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check className="h-5 w-5 text-white" />
              </div>
            ) : !m.isBeforeCreation && !m.isFuture ? (
              <div className="w-10 h-10 rounded-full border-2 border-muted-foreground/30" />
            ) : (
              <div className="w-10 h-10" />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function HabitDetailPage({ habitId }: HabitDetailPageProps) {
  const { toast } = useToast();
  const { selectedYear } = useYear();
  const [, navigate] = useLocation();
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const today = new Date();
  const currentYear = today.getFullYear();
  const todayKey = formatDateKey(today);
  const todayWeekKey = `${today.getFullYear()}-W${getWeekNumber(today).toString().padStart(2, "0")}`;
  const todayMonthKey = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, "0")}`;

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

  const handleToggle = (dateKey: string, completed: boolean) => {
    if (!habit) return;
    toggleCompletionMutation.mutate({ habitId: habit.id, date: dateKey, completed });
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

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">{selectedYear} History</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedYear > currentYear ? (
              <p className="text-sm text-muted-foreground text-center py-8">No data for this year yet.</p>
            ) : habit.type === "daily" ? (
              <DailyCalendarView
                selectedYear={selectedYear}
                completionMap={completionMap}
                skippedKeysSet={skippedKeysSet}
                habitCreatedKey={habitCreatedKey}
                todayKey={todayKey}
                onToggle={handleToggle}
              />
            ) : habit.type === "weekly" ? (
              <WeeklyGridView
                selectedYear={selectedYear}
                completionMap={completionMap}
                skippedKeysSet={skippedKeysSet}
                habitCreatedKey={habitCreatedKey}
                todayWeekKey={selectedYear < currentYear ? `${selectedYear}-W52` : todayWeekKey}
                onToggle={handleToggle}
              />
            ) : (
              <MonthlyGridView
                selectedYear={selectedYear}
                completionMap={completionMap}
                skippedKeysSet={skippedKeysSet}
                habitCreatedKey={habitCreatedKey}
                todayMonthKey={selectedYear < currentYear ? `${selectedYear}-12` : todayMonthKey}
                onToggle={handleToggle}
              />
            )}
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-6 mb-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
              <Check className="h-3 w-3 text-white" />
            </div>
            <span>Completed</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full border-2 border-muted-foreground/30" />
            <span>Missed</span>
          </div>
          <div className="flex items-center gap-2">
            <SkipForward className="h-4 w-4 text-muted-foreground" />
            <span>Skipped</span>
          </div>
        </div>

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

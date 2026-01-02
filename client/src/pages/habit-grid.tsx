import { useMemo, useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { GradeBadge, GradeDisplay } from "@/components/grade-display";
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
import { Edit2, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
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
import type { HabitWithCompletions, Category, Habit } from "@shared/schema";

type HabitType = "daily" | "weekly" | "monthly";

interface HabitGridPageProps {
  type: HabitType;
  title: string;
}

function getColumnCountForWidth(width: number, type: HabitType): number {
  if (width < 480) return type === "daily" ? 3 : 4;
  if (width < 768) return type === "daily" ? 5 : 6;
  if (width < 1024) return type === "daily" ? 7 : 8;
  return type === "daily" ? 14 : 12;
}

function useResponsiveColumnCount(type: HabitType): number {
  const [columnCount, setColumnCount] = useState(() => {
    if (typeof window === "undefined") return 7;
    return getColumnCountForWidth(window.innerWidth, type);
  });

  useEffect(() => {
    const handleResize = () => {
      setColumnCount(getColumnCountForWidth(window.innerWidth, type));
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [type]);

  return columnCount;
}

export default function HabitGridPage({ type, title }: HabitGridPageProps) {
  const { toast } = useToast();
  const { selectedYear } = useYear();
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [offset, setOffset] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const visibleCount = useResponsiveColumnCount(type);

  const { data: userProfile } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const curveEnabled = userProfile?.curveEnabled ?? false;
  const curveValue = userProfile?.curveValue ?? 0;

  const today = new Date();
  const currentYear = today.getFullYear();
  const isCurrentYear = selectedYear === currentYear;

  useEffect(() => {
    setOffset(0);
  }, [selectedYear]);

  const { data: habits, isLoading: habitsLoading } = useQuery<HabitWithCompletions[]>({
    queryKey: ["/api/habits"],
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const toggleCompletionMutation = useMutation({
    mutationFn: async ({ habitId, date, completed }: { habitId: string; date: string; completed: boolean }) => {
      return apiRequest("POST", "/api/completions", { habitId, date, completed });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update habit", variant: "destructive" });
    },
  });

  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { title: string; emoji: string; type: string; categoryId: string | null } }) => {
      return apiRequest("PATCH", `/api/habits/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
      setEditingHabit(null);
      toast({ title: "Success", description: "Habit updated successfully" });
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
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
      setDeletingHabit(null);
      toast({ title: "Success", description: "Habit deleted successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete habit", variant: "destructive" });
    },
  });

  // Generate date columns based on type - bounded by selected year (Jan 1 - Dec 31)
  const columns = useMemo(() => {
    const cols: { key: string; label: string; subLabel: string; isCurrent: boolean; isPast: boolean }[] = [];
    const todayKey = formatDateKey(today);
    const currentWeekKey = `${today.getFullYear()}-W${getWeekNumber(today).toString().padStart(2, "0")}`;
    const currentMonthKey = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, "0")}`;
    
    // Year boundaries
    const yearStart = new Date(selectedYear, 0, 1);
    const yearEnd = new Date(selectedYear, 11, 31);

    if (type === "daily") {
      // For current year: center around today with offset
      // For past year: show from Dec 31 going backwards
      // For future year: show from Jan 1 going forwards
      let baseDate: Date;
      if (isCurrentYear) {
        baseDate = new Date(today);
        baseDate.setDate(baseDate.getDate() - offset);
      } else if (selectedYear < currentYear) {
        baseDate = new Date(yearEnd);
        baseDate.setDate(baseDate.getDate() - offset);
      } else {
        baseDate = new Date(yearStart);
        baseDate.setDate(baseDate.getDate() + offset);
      }
      
      // Clamp base date to year boundaries
      if (baseDate < yearStart) baseDate = new Date(yearStart);
      if (baseDate > yearEnd) baseDate = new Date(yearEnd);
      
      // Generate columns from baseDate
      for (let i = 0; i < visibleCount; i++) {
        const date = new Date(baseDate);
        date.setDate(date.getDate() + i - Math.floor(visibleCount / 2));
        
        // Only include if within selected year
        if (date.getFullYear() !== selectedYear) continue;
        
        const key = formatDateKey(date);
        const isCurrent = key === todayKey && isCurrentYear;
        const isPast = isCurrentYear ? key < todayKey : selectedYear < currentYear;
        cols.push({
          key,
          label: date.getDate().toString(),
          subLabel: getMonthName(date.getMonth()),
          isCurrent,
          isPast,
        });
      }
    } else if (type === "weekly") {
      // Calculate reference week number
      let refWeek: number;
      if (isCurrentYear) {
        refWeek = getWeekNumber(today) - offset;
      } else if (selectedYear < currentYear) {
        refWeek = 52 - offset;
      } else {
        refWeek = 1 + offset;
      }
      
      // Clamp to 1-52
      refWeek = Math.max(1, Math.min(52, refWeek));
      
      // Generate weeks centered around reference
      for (let i = 0; i < visibleCount; i++) {
        const weekNum = refWeek + i - Math.floor(visibleCount / 2);
        
        if (weekNum < 1 || weekNum > 52) continue;
        
        const key = `${selectedYear}-W${weekNum.toString().padStart(2, "0")}`;
        const isCurrent = key === currentWeekKey && isCurrentYear;
        const isPast = isCurrentYear ? key < currentWeekKey : selectedYear < currentYear;
        cols.push({
          key,
          label: `W${weekNum}`,
          subLabel: selectedYear.toString(),
          isCurrent,
          isPast,
        });
      }
    } else {
      // Monthly: 12 months in a year, show them all or centered around reference
      let refMonth: number;
      if (isCurrentYear) {
        refMonth = today.getMonth() - offset;
      } else if (selectedYear < currentYear) {
        refMonth = 11 - offset;
      } else {
        refMonth = 0 + offset;
      }
      
      // Clamp to 0-11
      refMonth = Math.max(0, Math.min(11, refMonth));
      
      for (let i = 0; i < visibleCount; i++) {
        const month = refMonth + i - Math.floor(visibleCount / 2);
        
        if (month < 0 || month > 11) continue;
        
        const key = `${selectedYear}-${(month + 1).toString().padStart(2, "0")}`;
        const isCurrent = key === currentMonthKey && isCurrentYear;
        const isPast = isCurrentYear ? key < currentMonthKey : selectedYear < currentYear;
        cols.push({
          key,
          label: getMonthName(month),
          subLabel: selectedYear.toString(),
          isCurrent,
          isPast,
        });
      }
    }

    return cols;
  }, [type, offset, today, currentYear, selectedYear, isCurrentYear, visibleCount]);

  // Filter habits by type
  const filteredHabits = useMemo(() => {
    if (!habits) return [];
    return habits.filter((h) => h.type === type);
  }, [habits, type]);

  // Calculate column stats (percentage for each date)
  const columnStats = useMemo(() => {
    const stats: Record<string, { completed: number; total: number }> = {};
    
    columns.forEach((col) => {
      let completed = 0;
      let total = filteredHabits.length;

      filteredHabits.forEach((habit) => {
        const completion = habit.completions.find((c) => c.date === col.key);
        if (completion?.completed) {
          completed++;
        }
      });

      stats[col.key] = { completed, total };
    });

    return stats;
  }, [columns, filteredHabits]);

  // Get today's date key for comparison
  const todayKey = formatDateKey(today);

  // Helper to check if a column date is in the past or current (not future) - within selected year
  const isDateKeyPastOrCurrent = (dateKey: string): boolean => {
    // For past years, all dates are "past" (completed tracking period)
    if (selectedYear < currentYear) return true;
    // For future years, all dates are "future" (no tracking yet, but grid shows for planning)
    if (selectedYear > currentYear) return false;
    
    // Current year - compare with today
    if (type === "daily") {
      return dateKey <= todayKey;
    } else if (type === "weekly") {
      const currentWeekKey = `${today.getFullYear()}-W${getWeekNumber(today).toString().padStart(2, "0")}`;
      return dateKey <= currentWeekKey;
    } else {
      const currentMonthKey = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, "0")}`;
      return dateKey <= currentMonthKey;
    }
  };

  // Helper to check if a date key is within the selected year
  const isInSelectedYear = (dateKey: string): boolean => {
    return dateKey.startsWith(`${selectedYear}`);
  };

  // Check if the selected year is in the future (for showing empty planning grid)
  const isFutureYear = selectedYear > currentYear;

  // Helper to check if a column date is on or after habit creation
  const isDateKeyAfterCreation = (dateKey: string, createdAt: string): boolean => {
    if (type === "daily") {
      return dateKey >= createdAt;
    } else if (type === "weekly") {
      const createdDate = new Date(createdAt);
      const createdWeekKey = `${createdDate.getFullYear()}-W${getWeekNumber(createdDate).toString().padStart(2, "0")}`;
      return dateKey >= createdWeekKey;
    } else {
      const createdDate = new Date(createdAt);
      const createdMonthKey = `${createdDate.getFullYear()}-${(createdDate.getMonth() + 1).toString().padStart(2, "0")}`;
      return dateKey >= createdMonthKey;
    }
  };

  // Calculate habit stats (percentage for each habit - only count within selected year)
  const habitStats = useMemo(() => {
    const stats: Record<string, { completed: number; total: number }> = {};

    filteredHabits.forEach((habit) => {
      const createdAt = habit.createdAt || todayKey;
      
      // Only count columns that are: after creation AND not in the future AND within selected year
      const validColumns = columns.filter((col) => 
        isDateKeyAfterCreation(col.key, createdAt) && 
        isDateKeyPastOrCurrent(col.key) &&
        isInSelectedYear(col.key)
      );
      
      const total = validColumns.length;
      const completed = validColumns.filter((col) => {
        const completion = habit.completions.find((c) => c.date === col.key);
        return completion?.completed;
      }).length;

      stats[habit.id] = { completed, total };
    });

    return stats;
  }, [filteredHabits, columns, todayKey, type, selectedYear]);

  const getCompletionStatus = (habitId: string, dateKey: string): boolean => {
    const habit = filteredHabits.find((h) => h.id === habitId);
    if (!habit) return false;
    const completion = habit.completions.find((c) => c.date === dateKey);
    return completion?.completed ?? false;
  };

  const handleToggleCompletion = (habitId: string, dateKey: string) => {
    const currentStatus = getCompletionStatus(habitId, dateKey);
    toggleCompletionMutation.mutate({
      habitId,
      date: dateKey,
      completed: !currentStatus,
    });
  };

  const handleEditHabit = (habit: Habit) => {
    setEditingHabit(habit);
  };

  const handleSubmitHabit = (data: { title: string; emoji: string; type: string; categoryId: string | null }) => {
    if (editingHabit) {
      updateHabitMutation.mutate({ id: editingHabit.id, data });
    }
  };

  return (
    <div className="h-full flex flex-col px-4 sm:px-6 py-4 sm:py-8 overflow-hidden">
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap flex-shrink-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setOffset((o) => o + 1)}
            data-testid="button-nav-prev"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOffset(0)}
            data-testid="button-nav-today"
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setOffset((o) => o - 1)}
            data-testid="button-nav-next"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card className="flex-1 min-h-0 overflow-hidden">
        <CardContent className="p-0 h-full min-h-0">
          {habitsLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredHabits.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-12 text-center">
              <p className="text-muted-foreground mb-2">
                No {type} habits yet.
              </p>
              <p className="text-sm text-muted-foreground">
                Click the + button to create your first {type} habit.
              </p>
            </div>
          ) : (
            <div 
              className="h-full overflow-x-auto overflow-y-auto" 
              ref={scrollRef}
              style={{ "--header-row-height": "41px" } as React.CSSProperties}
            >
              <div className="min-w-max relative">
                <table className="w-full border-collapse">
                  <thead className="bg-card">
                    <tr className="border-b bg-card">
                      <th className="sticky left-0 top-0 z-50 bg-background dark:bg-background p-2 text-left w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                        <span className="text-xs font-medium text-muted-foreground">Habit</span>
                      </th>
                      {columns.map((col) => (
                        <th
                          key={col.key}
                          className={`sticky top-0 z-40 p-1 text-center w-[36px] md:w-[40px] bg-card ${
                            col.isCurrent ? "bg-primary/10" : ""
                          } ${col.isPast ? "opacity-50" : ""}`}
                        >
                          <div className="text-xs font-medium">{col.label}</div>
                          <div className="text-[10px] text-muted-foreground">{col.subLabel}</div>
                        </th>
                      ))}
                      <th className="sticky right-0 top-0 z-50 bg-background dark:bg-background p-2 text-center w-[56px] border-l shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                        <span className="text-xs font-medium text-muted-foreground">Grade</span>
                      </th>
                    </tr>
                    <tr className="border-b bg-muted dark:bg-muted">
                      <td className="sticky left-0 z-50 bg-muted dark:bg-muted p-1.5 text-xs text-muted-foreground w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)]" style={{ top: "var(--header-row-height)" }}>
                        <span className="truncate block">{type.charAt(0).toUpperCase() + type.slice(1)} Grade</span>
                      </td>
                      {columns.map((col) => {
                        const stats = columnStats[col.key];
                        const rawPercentage = calculatePercentage(stats?.completed ?? 0, stats?.total ?? 0);
                        const percentage = applyCurve(rawPercentage, curveEnabled, curveValue);
                        return (
                          <td
                            key={col.key}
                            className={`sticky z-40 p-1 text-center w-[36px] md:w-[40px] bg-muted dark:bg-muted ${col.isCurrent ? "bg-primary/10" : ""} ${col.isPast ? "opacity-50" : ""}`}
                            style={{ top: "var(--header-row-height)" }}
                          >
                            {stats?.total > 0 && (
                              <GradeBadge percentage={percentage} />
                            )}
                          </td>
                        );
                      })}
                      <td className="sticky right-0 z-50 bg-muted dark:bg-muted p-1.5 border-l w-[56px] shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]" style={{ top: "var(--header-row-height)" }} />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHabits.map((habit) => {
                      const category = categories.find((c) => c.id === habit.categoryId);
                      const stats = habitStats[habit.id];
                      const rawPercentage = calculatePercentage(stats?.completed ?? 0, stats?.total ?? 0);
                      const percentage = applyCurve(rawPercentage, curveEnabled, curveValue);

                      return (
                        <tr key={habit.id} className="border-b group">
                          <td className="sticky left-0 z-30 bg-background dark:bg-background p-1.5 w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                            <div className="flex items-center gap-1.5">
                              {category && (
                                <div
                                  className="w-0.5 h-6 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: category.color }}
                                />
                              )}
                              <span className="text-sm flex-shrink-0">{habit.emoji}</span>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-xs leading-tight break-words">{habit.title}</p>
                                {category && (
                                  <p className="text-[10px] text-muted-foreground truncate">{category.name}</p>
                                )}
                              </div>
                              <div className="hidden sm:flex items-center gap-0.5 invisible group-hover:visible flex-shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  onClick={() => handleEditHabit(habit)}
                                  data-testid={`button-edit-habit-${habit.id}`}
                                >
                                  <Edit2 className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-destructive"
                                  onClick={() => setDeletingHabit(habit)}
                                  data-testid={`button-delete-habit-${habit.id}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          </td>
                          {columns.map((col) => {
                            const isCompleted = getCompletionStatus(habit.id, col.key);
                            return (
                              <td
                                key={col.key}
                                className={`p-1 text-center w-[36px] md:w-[40px] bg-card cursor-pointer hover-elevate ${col.isCurrent ? "bg-primary/10" : ""} ${col.isPast ? "opacity-50" : ""}`}
                                onClick={() => handleToggleCompletion(habit.id, col.key)}
                              >
                                <Checkbox
                                  checked={isCompleted}
                                  onCheckedChange={() => {}}
                                  className="mx-auto h-4 w-4 pointer-events-none"
                                  data-testid={`checkbox-${habit.id}-${col.key}`}
                                />
                              </td>
                            );
                          })}
                          <td className="sticky right-0 z-30 bg-background dark:bg-background p-1.5 text-center border-l w-[56px] shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                            <GradeDisplay percentage={percentage} size="sm" showPercentage={false} />
                            <span className="text-[10px] text-muted-foreground">{percentage}%</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <HabitFormDialog
        open={!!editingHabit}
        onOpenChange={(open) => {
          if (!open) {
            setEditingHabit(null);
          }
        }}
        onSubmit={handleSubmitHabit}
        categories={categories}
        habit={editingHabit}
        isLoading={updateHabitMutation.isPending}
      />

      <AlertDialog open={!!deletingHabit} onOpenChange={() => setDeletingHabit(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Habit</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{deletingHabit?.title}&quot;? This action cannot be undone and all completion history will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingHabit && deleteHabitMutation.mutate(deletingHabit.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

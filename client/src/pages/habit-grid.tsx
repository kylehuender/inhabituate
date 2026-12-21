import { useMemo, useState, useRef, useEffect, useLayoutEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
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
import type { User } from "@shared/schema";
import { habitYearStat, parseDateKey, periodFor, periodKeyFor, periodsInYear } from "@/lib/periods";
import { Edit2, Trash2, ChevronLeft, ChevronRight, MoreVertical, SkipForward } from "lucide-react";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { HabitWithCompletions, Category, Habit, SkippedPeriod } from "@shared/schema";

type HabitType = "daily" | "weekly" | "monthly";

interface HabitGridPageProps {
  type: HabitType;
  title: string;
  /** Shown inside the Daily/Weekly/Monthly screen: no page title. */
  embedded?: boolean;
}

function getColumnCountForWidth(width: number, type: HabitType): number {
  if (width < 480) return type === "daily" ? 3 : 3;
  if (width < 768) return type === "daily" ? 7 : 6;
  if (width < 1024) return type === "daily" ? 9 : 8;
  return type === "daily" ? 12 : 12;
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

export default function HabitGridPage({ type, title, embedded = false }: HabitGridPageProps) {
  const { toast } = useToast();
  const { selectedYear } = useYear();
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [offset, setOffset] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(41);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRowRef = useRef<HTMLTableRowElement>(null);
  const visibleCount = useResponsiveColumnCount(type);

  useLayoutEffect(() => {
    const headerRow = headerRowRef.current;
    if (!headerRow) return;

    const updateHeight = () => {
      setHeaderHeight(headerRow.getBoundingClientRect().height);
    };

    updateHeight();
    
    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(headerRow);

    return () => resizeObserver.disconnect();
  }, []);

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

  const { data: skippedPeriods = [] } = useQuery<SkippedPeriod[]>({
    queryKey: ["/api/skipped-periods"],
  });

  const skippedKeysSet = useMemo(() => {
    return new Set(skippedPeriods.filter(s => s.type === type).map(s => s.dateKey));
  }, [skippedPeriods, type]);

  const toggleSkipMutation = useMutation({
    mutationFn: async ({ dateKey }: { dateKey: string }) => {
      return apiRequest("POST", "/api/skipped-periods/toggle", { dateKey, type });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/skipped-periods"] });
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to toggle skip", variant: "destructive" });
    },
  });

  const [, navigate] = useLocation();

  const toggleCompletionMutation = useMutation({
    mutationFn: async ({ habitId, date, completed }: { habitId: string; date: string; completed: boolean }) => {
      return apiRequest("POST", "/api/completions", { habitId, date, completed });
    },
    onMutate: async ({ habitId, date, completed }) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/habits"] });
      
      // Snapshot the previous value
      const previousHabits = queryClient.getQueryData<HabitWithCompletions[]>(["/api/habits"]);
      
      // Optimistically update to the new value
      if (previousHabits) {
        queryClient.setQueryData<HabitWithCompletions[]>(["/api/habits"], 
          previousHabits.map(habit => {
            if (habit.id !== habitId) return habit;
            
            const existingCompletion = habit.completions.find(c => c.date === date);
            if (existingCompletion) {
              return {
                ...habit,
                completions: habit.completions.map(c => 
                  c.date === date ? { ...c, completed } : c
                )
              };
            } else {
              return {
                ...habit,
                completions: [...habit.completions, { id: `temp-${Date.now()}`, habitId, date, completed }]
              };
            }
          })
        );
      }
      
      return { previousHabits };
    },
    onError: (_err, _variables, context) => {
      // Rollback on error
      if (context?.previousHabits) {
        queryClient.setQueryData(["/api/habits"], context.previousHabits);
      }
      toast({ title: "Error", description: "Failed to update habit", variant: "destructive" });
    },
    onSettled: () => {
      // Refetch to ensure server state is in sync
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      // Invalidate stats in background (don't block)
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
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

  // The visible window of days/weeks/months, centred on now (shifted by the arrows).
  const columns = useMemo(() => {
    const all = periodsInYear(type, selectedYear);
    const curKey = periodFor(type, today).key;
    let base = all.findIndex((p) => p.key === curKey);
    if (base < 0) base = selectedYear < currentYear ? all.length - 1 : 0;
    base -= offset;
    const start = Math.max(0, Math.min(all.length - visibleCount, base - Math.floor(visibleCount / 2)));
    return all.slice(start, start + visibleCount).map((p) => ({
      key: p.key,
      label: p.short,
      subLabel: type === "daily" ? getMonthName(p.start.getMonth()) : type === "weekly" ? `${getMonthName(p.start.getMonth())} ${p.start.getDate()}` : String(selectedYear),
      isCurrent: p.key === curKey,
      isPast: p.key < curKey,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, offset, selectedYear, currentYear, visibleCount]);

  // Filter habits by type
  const filteredHabits = useMemo(() => {
    if (!habits) return [];
    return habits.filter((h) => h.type === type);
  }, [habits, type]);

  // Get today's date key for comparison
  const todayKey = formatDateKey(today);

  // A column is open for check-offs if it isn't in the future.
  const isDateKeyPastOrCurrent = (dateKey: string): boolean => dateKey <= periodFor(type, today).key;

  // Helper to check if a date key is within the selected year
  const isInSelectedYear = (dateKey: string): boolean => {
    return dateKey.startsWith(`${selectedYear}`);
  };

  // Check if the selected year is in the future (for showing empty planning grid)
  const isFutureYear = selectedYear > currentYear;

  // Helper to check if a column is on or after the habit was added
  const isDateKeyAfterCreation = (dateKey: string, createdAt: string): boolean =>
    dateKey >= periodKeyFor(type, parseDateKey(createdAt));

  // Calculate column stats (percentage for each date) - skip skipped columns
  const columnStats = useMemo(() => {
    const stats: Record<string, { completed: number; total: number }> = {};
    
    columns.forEach((col) => {
      if (skippedKeysSet.has(col.key)) {
        stats[col.key] = { completed: 0, total: 0 };
        return;
      }

      let completed = 0;
      let total = 0;

      filteredHabits.forEach((habit) => {
        const createdAt = habit.createdAt || todayKey;
        if (!isDateKeyAfterCreation(col.key, createdAt)) return;
        
        total++;
        const completion = habit.completions.find((c) => c.date === col.key);
        if (completion?.completed) {
          completed++;
        }
      });

      stats[col.key] = { completed, total };
    });

    return stats;
  }, [columns, filteredHabits, todayKey, type, skippedKeysSet]);

  // Each habit's grade for the year (curve applied when displayed)
  const habitStats = useMemo(() => {
    const stats: Record<string, { completed: number; total: number }> = {};
    filteredHabits.forEach((habit) => {
      const { completed, total } = habitYearStat(habit, selectedYear, skippedKeysSet);
      stats[habit.id] = { completed, total };
    });
    return stats;
  }, [filteredHabits, selectedYear, skippedKeysSet]);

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
    <div className={embedded ? "h-full flex flex-col pt-2 overflow-hidden" : "h-full flex flex-col px-4 sm:px-6 py-4 sm:py-8 overflow-hidden"}>
      <div className={`flex items-center mb-3 gap-2 flex-wrap flex-shrink-0 ${embedded ? "justify-end px-1" : "justify-between"}`}>
        {embedded ? <p className="mr-auto text-xs text-muted-foreground">Tap a column header to skip it</p> : <h1 className="text-2xl font-semibold">{title}</h1>}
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
      <Card className="flex-1 min-h-0 overflow-hidden rounded-2xl shadow-sm">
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
            >
              <div className="min-w-max relative">
                <table className="w-full border-collapse">
                  <thead className="bg-card" style={{ position: 'sticky', top: 0, zIndex: 30 }}>
                    <tr ref={headerRowRef} className="bg-card">
                      <th className="sticky left-0 z-[5] bg-background dark:bg-background p-2 text-left w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                        <span className="text-muted-foreground font-bold text-[14px]">Habit</span>
                      </th>
                      {columns.map((col) => {
                        const isSkipped = skippedKeysSet.has(col.key);
                        const isFutureColumn = !isDateKeyPastOrCurrent(col.key);
                        const canToggleSkip = !isFutureColumn && !toggleSkipMutation.isPending;
                        return (
                          <th
                            key={col.key}
                            className={`p-1 text-center w-[36px] md:w-[40px] bg-card ${
                              col.isCurrent && !isSkipped ? "bg-primary/10" : ""
                            } ${isSkipped ? "opacity-40" : col.isPast ? "opacity-50" : ""} ${canToggleSkip ? "cursor-pointer" : ""} select-none group/col`}
                            onClick={canToggleSkip ? () => toggleSkipMutation.mutate({ dateKey: col.key }) : undefined}
                            title={isFutureColumn ? "" : isSkipped ? "Click to unskip" : "Click to skip this column"}
                            data-testid={`col-header-${col.key}`}
                          >
                            <div className="text-muted-foreground font-bold text-[14px]">{col.label}</div>
                            <div className="text-[10px] text-muted-foreground">{col.subLabel}</div>
                            {isSkipped && (
                              <SkipForward className="h-3 w-3 text-muted-foreground mx-auto mt-0.5" />
                            )}
                          </th>
                        );
                      })}
                      <th className="sticky right-0 z-[5] bg-background dark:bg-background p-2 text-center w-[56px] border-l shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                        <span className="text-muted-foreground text-[14px] font-bold">Grade</span>
                      </th>
                    </tr>
                    <tr className="border-b bg-muted dark:bg-muted">
                      <td className="sticky left-0 z-[5] bg-muted dark:bg-muted p-1.5 text-xs text-muted-foreground w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)]">
                        <span className="truncate block">{type.charAt(0).toUpperCase() + type.slice(1)} Grade</span>
                      </td>
                      {columns.map((col) => {
                        const isSkipped = skippedKeysSet.has(col.key);
                        const stats = columnStats[col.key];
                        const rawPercentage = calculatePercentage(stats?.completed ?? 0, stats?.total ?? 0);
                        const percentage = applyCurve(rawPercentage, curveEnabled, curveValue);
                        return (
                          <td
                            key={col.key}
                            className={`p-1 text-center w-[36px] md:w-[40px] bg-muted dark:bg-muted ${col.isCurrent && !isSkipped ? "bg-primary/10" : ""} ${isSkipped ? "opacity-30 bg-muted/50" : col.isPast ? "opacity-50" : ""}`}
                          >
                            {!isSkipped && stats?.total > 0 && (
                              <div className="flex flex-col items-center gap-0.5">
                                <GradeBadge percentage={percentage} />
                                <span className="text-[10px] text-muted-foreground">{Math.round(percentage)}%</span>
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="sticky right-0 z-[5] bg-muted dark:bg-muted p-1.5 border-l w-[56px] shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]" />
                    </tr>
                  </thead>
                  <tbody className="relative">
                    {filteredHabits.map((habit) => {
                      const category = categories.find((c) => c.id === habit.categoryId);
                      const stats = habitStats[habit.id];
                      const rawPercentage = calculatePercentage(stats?.completed ?? 0, stats?.total ?? 0);
                      const percentage = applyCurve(rawPercentage, curveEnabled, curveValue);

                      return (
                        <tr key={habit.id} className="border-b group">
                          <td className="sticky left-0 z-[2] bg-background dark:bg-background p-1.5 w-[60px] sm:w-[75px] md:w-[90px] shadow-[2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[2px_0_8px_-2px_rgba(0,0,0,0.4)] pl-[6px] pr-[6px] pt-[0px] pb-[0px]">
                            <div className="flex items-center gap-1.5">
                              {category && (
                                <div
                                  className="w-0.5 h-6 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: category.color }}
                                />
                              )}
                              <span className="text-sm flex-shrink-0">{habit.emoji}</span>
                              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/habits/${habit.id}`)} data-testid={`link-habit-detail-${habit.id}`}>
                                <p className="break-words text-[14px] font-bold hover:underline">{habit.title}</p>
                                {category && (
                                  <p className="text-muted-foreground truncate text-[12px]">{category.name}</p>
                                )}
                              </div>
                              {/* Mobile action menu */}
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 flex-shrink-0 sm:hidden"
                                    data-testid={`button-habit-menu-${habit.id}`}
                                  >
                                    <MoreVertical className="h-3 w-3" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-1" align="start">
                                  <div className="flex flex-col gap-1">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="justify-start gap-2"
                                      onClick={() => handleEditHabit(habit)}
                                      data-testid={`button-edit-habit-mobile-${habit.id}`}
                                    >
                                      <Edit2 className="h-4 w-4" />
                                      Edit
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="justify-start gap-2 text-destructive"
                                      onClick={() => setDeletingHabit(habit)}
                                      data-testid={`button-delete-habit-mobile-${habit.id}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      Delete
                                    </Button>
                                  </div>
                                </PopoverContent>
                              </Popover>
                              {/* Desktop hover buttons */}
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
                            const createdAt = habit.createdAt || todayKey;
                            const habitExisted = isDateKeyAfterCreation(col.key, createdAt);
                            const isSkipped = skippedKeysSet.has(col.key);
                            const isCompleted = habitExisted && !isSkipped ? getCompletionStatus(habit.id, col.key) : false;
                            return (
                              <td
                                key={col.key}
                                className={`p-1 text-center w-[36px] md:w-[40px] bg-card ${habitExisted && !isSkipped ? "cursor-pointer" : ""} ${col.isCurrent && !isSkipped ? "bg-primary/10" : ""} ${isSkipped ? "opacity-30 bg-muted/50" : col.isPast ? "opacity-50" : ""}`}
                                onClick={habitExisted && !isSkipped ? () => handleToggleCompletion(habit.id, col.key) : undefined}
                              >
                                {habitExisted && !isSkipped ? (
                                  <Checkbox
                                    checked={isCompleted}
                                    onCheckedChange={() => {}}
                                    className="mx-auto h-4 w-4 pointer-events-none"
                                    data-testid={`checkbox-${habit.id}-${col.key}`}
                                  />
                                ) : isSkipped && habitExisted ? (
                                  <span className="text-[10px] text-muted-foreground">--</span>
                                ) : null}
                              </td>
                            );
                          })}
                          <td className="sticky right-0 z-[2] bg-background dark:bg-background p-1.5 text-center border-l w-[56px] shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.15)] dark:shadow-[-2px_0_8px_-2px_rgba(0,0,0,0.4)]">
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

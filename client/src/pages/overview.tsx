import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { CircularGradeChart } from "@/components/circular-grade-chart";
import { FloatingActionButton } from "@/components/floating-action-button";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { OnboardingOverlay } from "@/components/onboarding-overlay";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useYear } from "@/components/year-provider";
import { formatDateKey, calculatePercentage } from "@/lib/gradeUtils";
import { CheckCircle2, ArrowRight, Plus, Sparkles } from "lucide-react";
import type { HabitWithCompletions, Category } from "@shared/schema";
import type { User } from "@shared/models/auth";

interface HabitTemplate {
  title: string;
  emoji: string;
  type: "daily" | "weekly" | "monthly";
}

const habitTemplates: HabitTemplate[] = [
  { title: "Drink 8 glasses of water", emoji: "💧", type: "daily" },
  { title: "Exercise for 30 minutes", emoji: "🏃", type: "daily" },
  { title: "Read for 20 minutes", emoji: "📖", type: "daily" },
  { title: "Meditate for 10 minutes", emoji: "🧘", type: "daily" },
  { title: "Write in journal", emoji: "📝", type: "daily" },
  { title: "Get 8 hours of sleep", emoji: "😴", type: "daily" },
  { title: "Take vitamins", emoji: "💊", type: "daily" },
  { title: "No social media", emoji: "📵", type: "daily" },
  { title: "Practice gratitude", emoji: "🙏", type: "daily" },
  { title: "Learn something new", emoji: "🎓", type: "daily" },
  { title: "Call a friend or family", emoji: "📞", type: "weekly" },
  { title: "Meal prep for the week", emoji: "🥗", type: "weekly" },
  { title: "Deep clean one room", emoji: "🧹", type: "weekly" },
  { title: "Review weekly goals", emoji: "🎯", type: "weekly" },
  { title: "Read a book", emoji: "📚", type: "monthly" },
  { title: "Try a new recipe", emoji: "👨‍🍳", type: "monthly" },
];

const motivationalHeadlines = [
  (name: string) => `You've got this, ${name}!`,
  (name: string) => `Keep crushing those habits, ${name}!`,
  (name: string) => `${name}, you're doing great!`,
  (name: string) => `Today is your day, ${name}!`,
  (name: string) => `Stay consistent, ${name}!`,
  (name: string) => `One habit at a time, ${name}!`,
  (name: string) => `${name}, let's make today count!`,
  (name: string) => `Keep up the momentum, ${name}!`,
  (name: string) => `${name}, small steps lead to big wins!`,
  (name: string) => `You're building something great, ${name}!`,
  (name: string) => `${name}, consistency is key!`,
  (name: string) => `Every day matters, ${name}!`,
  (name: string) => `${name}, your future self will thank you!`,
  (name: string) => `Progress over perfection, ${name}!`,
  (name: string) => `${name}, you're on the right track!`,
];

export default function OverviewPage() {
  const { toast } = useToast();
  const { selectedYear } = useYear();
  const [isHabitDialogOpen, setIsHabitDialogOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [headlineIndex] = useState(() => Math.floor(Math.random() * motivationalHeadlines.length));
  const today = new Date();
  const todayKey = formatDateKey(today);
  const currentYear = today.getFullYear();
  const isCurrentYear = selectedYear === currentYear;

  const { data: userProfile } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const { data: habits, isLoading: habitsLoading } = useQuery<HabitWithCompletions[]>({
    queryKey: ["/api/habits"],
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: overallStats } = useQuery<{ percentage: number; totalCompleted: number; totalHabits: number }>({
    queryKey: ["/api/stats/overall", selectedYear],
    queryFn: async () => {
      const res = await fetch(`/api/stats/overall?year=${selectedYear}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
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

  const createHabitMutation = useMutation({
    mutationFn: async (data: { title: string; emoji: string; type: string; categoryId: string | null }) => {
      return apiRequest("POST", "/api/habits", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ predicate: (query) => 
        query.queryKey[0] === "/api/stats/overall" 
      });
      toast({ title: "Success", description: "Habit created successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create habit", variant: "destructive" });
    },
  });

  // Get today's daily habits with their completion status (only habits created on or before today)
  const todaysHabits = useMemo(() => {
    if (!habits) return [];
    
    return habits
      .filter((h) => {
        if (h.type !== "daily") return false;
        // Only include habits created on or before today
        const createdAt = h.createdAt || todayKey;
        return createdAt <= todayKey;
      })
      .map((habit) => {
        const completion = habit.completions.find((c) => c.date === todayKey);
        return {
          ...habit,
          isCompleted: completion?.completed ?? false,
        };
      });
  }, [habits, todayKey]);

  const uncompletedHabits = todaysHabits.filter((h) => !h.isCompleted);
  const completedCount = todaysHabits.filter((h) => h.isCompleted).length;
  const todayPercentage = calculatePercentage(completedCount, todaysHabits.length);
  const allCompleted = uncompletedHabits.length === 0 && todaysHabits.length > 0;

  const handleToggleCompletion = (habitId: string, currentlyCompleted: boolean) => {
    toggleCompletionMutation.mutate({
      habitId,
      date: todayKey,
      completed: !currentlyCompleted,
    });
  };

  const formatTodayDate = () => {
    return today.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const userName = userProfile?.firstName || "there";
  const motivationalHeadline = motivationalHeadlines[headlineIndex](userName);

  // Show onboarding for new users with no habits
  useEffect(() => {
    if (
      !habitsLoading &&
      habits &&
      habits.length === 0 &&
      userProfile &&
      !userProfile.hasCompletedOnboarding
    ) {
      setShowOnboarding(true);
    }
  }, [habits, habitsLoading, userProfile]);

  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
  };

  const handleOnboardingCreateHabit = () => {
    setIsHabitDialogOpen(true);
  };

  const handleAddTemplate = (template: HabitTemplate) => {
    createHabitMutation.mutate({
      title: template.title,
      emoji: template.emoji,
      type: template.type,
      categoryId: null,
    });
  };

  // Filter out templates that already exist as habits (by title match)
  const availableTemplates = useMemo(() => {
    if (!habits) return habitTemplates;
    const existingTitles = new Set(habits.map((h) => h.title.toLowerCase()));
    return habitTemplates.filter((t) => !existingTitles.has(t.title.toLowerCase()));
  }, [habits]);

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-4xl mx-auto px-6 py-8">
      <h1 
        className="text-2xl md:text-3xl text-center mb-8 font-extrabold"
        data-testid="text-motivational-headline"
      >
        {motivationalHeadline}
      </h1>
      <Card className="mb-8">
        <CardContent className="p-8">
          <div className="flex flex-col items-center">
            <p className="text-sm text-muted-foreground mb-4">Overall Habit Grade</p>
            <CircularGradeChart percentage={overallStats?.percentage ?? 0} size={180} />
          </div>
        </CardContent>
      </Card>

      {isCurrentYear ? (
        <>
          <div className="mb-6">
            <h2 className="text-lg font-semibold" data-testid="text-today-date">{formatTodayDate()}</h2>
            <p className="text-sm text-muted-foreground">
              {todaysHabits.length > 0 
                ? `${completedCount} of ${todaysHabits.length} habits completed (${todayPercentage}%)`
                : "No daily habits yet. Create one to get started!"}
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Today&apos;s Habits</CardTitle>
            </CardHeader>
            <CardContent>
              {habitsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-4">
                      <Skeleton className="h-5 w-5 rounded" />
                      <Skeleton className="h-8 w-8 rounded-full" />
                      <Skeleton className="h-4 flex-1" />
                    </div>
                  ))}
                </div>
              ) : allCompleted ? (
                <div className="flex flex-col items-center py-12 text-center">
                  <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
                  <h3 className="text-lg font-medium mb-2" data-testid="text-congrats">
                    Congratulations!
                  </h3>
                  <p className="text-muted-foreground">
                    You&apos;ve completed all of your habits today.
                  </p>
                </div>
              ) : todaysHabits.length === 0 ? (
                <div className="flex flex-col items-center py-12 text-center">
                  <p className="text-muted-foreground mb-4">
                    No daily habits yet. Create your first habit to get started!
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {uncompletedHabits.map((habit) => {
                    const category = categories.find((c) => c.id === habit.categoryId);
                    return (
                      <div
                        key={habit.id}
                        className="flex items-center gap-4 p-3 rounded-lg hover-elevate"
                        data-testid={`habit-item-${habit.id}`}
                      >
                        <Checkbox
                          checked={habit.isCompleted}
                          onCheckedChange={() => handleToggleCompletion(habit.id, habit.isCompleted)}
                          data-testid={`checkbox-habit-${habit.id}`}
                        />
                        <span className="text-2xl">{habit.emoji}</span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{habit.title}</p>
                          {category && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <div
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: category.color }}
                              />
                              <span className="text-xs text-muted-foreground">{category.name}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {availableTemplates.length > 0 && (
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  Quick Add Suggestions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Get started quickly with these popular habits
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableTemplates.slice(0, 8).map((template, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddTemplate(template)}
                      disabled={createHabitMutation.isPending}
                      className="flex items-center gap-2"
                      data-testid={`button-template-${index}`}
                    >
                      <span>{template.emoji}</span>
                      <span className="truncate max-w-[150px]">{template.title}</span>
                      <Plus className="h-3 w-3 ml-1" />
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="mt-4 flex justify-center">
            <Button variant="ghost" asChild data-testid="link-view-all-habits">
              <Link href="/daily" className="flex items-center gap-2">
                View all habits...
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </>
      ) : (
        <Card>
          <CardContent className="p-8">
            <div className="flex flex-col items-center text-center">
              <h2 className="text-xl font-semibold mb-2" data-testid="text-year-view">
                {selectedYear} Year Summary
              </h2>
              <p className="text-muted-foreground mb-4">
                {selectedYear < currentYear 
                  ? "Viewing historical data for this year"
                  : "This year hasn't started yet"}
              </p>
              <p className="text-sm text-muted-foreground">
                Use the habit grids to view detailed tracking data for {selectedYear}.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <FloatingActionButton onClick={() => setIsHabitDialogOpen(true)} />
      
      <HabitFormDialog
        open={isHabitDialogOpen}
        onOpenChange={setIsHabitDialogOpen}
        onSubmit={(data) => createHabitMutation.mutate(data)}
        categories={categories}
        isLoading={createHabitMutation.isPending}
      />
      
      <OnboardingOverlay
        open={showOnboarding}
        onComplete={handleOnboardingComplete}
        onCreateHabit={handleOnboardingCreateHabit}
        userName={userName}
      />
      </div>
    </div>
  );
}

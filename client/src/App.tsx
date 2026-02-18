import { useState } from "react";
import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { YearProvider, useYear } from "@/components/year-provider";
import { useAuth } from "@/hooks/use-auth";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { FloatingActionButton } from "@/components/floating-action-button";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Calendar } from "lucide-react";
import NotFound from "@/pages/not-found";
import LandingPage from "@/pages/landing";
import OverviewPage from "@/pages/overview";
import HabitGridPage from "@/pages/habit-grid";
import HabitDetailPage from "@/pages/habit-detail";
import SettingsPage from "@/pages/settings";
import type { Category } from "@shared/schema";

function AuthenticatedLayout() {
  const { selectedYear, setSelectedYear, availableYears } = useYear();
  const [location] = useLocation();
  const isSettingsPage = location === "/settings";
  
  const { data: overallStats } = useQuery<{ percentage: number }>({
    queryKey: ["/api/stats/overall", selectedYear],
    queryFn: async () => {
      const res = await fetch(`/api/stats/overall?year=${selectedYear}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
  });

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar overallPercentage={overallStats?.percentage ?? 0} />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header className="flex items-center justify-between gap-4 p-3 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            {!isSettingsPage && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <Select
                  value={selectedYear.toString()}
                  onValueChange={(value) => setSelectedYear(parseInt(value, 10))}
                >
                  <SelectTrigger className="w-24" data-testid="select-year">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableYears.map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </header>
          <main className="flex-1 overflow-hidden bg-background">
            <Switch>
              <Route path="/" component={OverviewPage} />
              <Route path="/daily">
                {() => <HabitGridPage type="daily" title="Daily Habits" />}
              </Route>
              <Route path="/weekly">
                {() => <HabitGridPage type="weekly" title="Weekly Habits" />}
              </Route>
              <Route path="/monthly">
                {() => <HabitGridPage type="monthly" title="Monthly Habits" />}
              </Route>
              <Route path="/habits/:id">
                {(params) => <HabitDetailPage habitId={params.id} />}
              </Route>
              <Route path="/settings" component={SettingsPage} />
              <Route component={NotFound} />
            </Switch>
          </main>
          <footer className="py-2 px-4 border-t bg-background">
            <p className="text-xs text-muted-foreground text-center">©2025-2026 InHabituate, LLC. All Rights Reserved.</p>
          </footer>
        </div>
      </div>
    </SidebarProvider>
  );
}

function AppContent() {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LandingPage />;
  }

  return (
    <YearProvider>
      <AuthenticatedLayout />
    </YearProvider>
  );
}

function GlobalFAB() {
  const { toast } = useToast();
  const [location] = useLocation();
  const [isHabitDialogOpen, setIsHabitDialogOpen] = useState(false);
  const { isAuthenticated } = useAuth();

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
    enabled: isAuthenticated,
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
      setIsHabitDialogOpen(false);
      toast({ title: "Success", description: "Habit created successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create habit", variant: "destructive" });
    },
  });

  const getDefaultHabitType = () => {
    if (location === "/daily") return "daily";
    if (location === "/weekly") return "weekly";
    if (location === "/monthly") return "monthly";
    return "daily";
  };

  const handleSubmitHabit = (data: { title: string; emoji: string; type: string; categoryId: string | null }) => {
    createHabitMutation.mutate(data);
  };

  const showFAB = isAuthenticated && location !== "/settings";

  if (!showFAB) return null;

  return (
    <>
      {!isHabitDialogOpen && (
        <FloatingActionButton onClick={() => setIsHabitDialogOpen(true)} />
      )}
      <HabitFormDialog
        open={isHabitDialogOpen}
        onOpenChange={setIsHabitDialogOpen}
        onSubmit={handleSubmitHabit}
        categories={categories}
        defaultType={getDefaultHabitType()}
        isLoading={createHabitMutation.isPending}
      />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="habit-tracker-theme">
        <TooltipProvider>
          <Toaster />
          <AppContent />
          <GlobalFAB />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

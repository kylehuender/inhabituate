import { useEffect, useState } from "react";
import { Router, Switch, Route, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { YearProvider, useYear } from "@/components/year-provider";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { FloatingActionButton } from "@/components/floating-action-button";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Calendar } from "lucide-react";
import NotFound from "@/pages/not-found";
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
      <div className="flex h-[100dvh] w-full pt-[env(safe-area-inset-top)]">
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
        </div>
      </div>
    </SidebarProvider>
  );
}

// When the app comes back to the foreground (e.g. the next morning), refresh
// so "today" and the grades are up to date.
function useRefreshOnResume() {
  useEffect(() => {
    let lastDay = new Date().toDateString();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const day = new Date().toDateString();
      if (day !== lastDay) {
        lastDay = day;
        window.location.reload();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
}

function AppContent() {
  useRefreshOnResume();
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

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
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

  const showFAB = location !== "/settings";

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
          <Router hook={useHashLocation}>
            <AppContent />
            <GlobalFAB />
          </Router>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

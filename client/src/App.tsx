import { useEffect, useState } from "react";
import { Router, Switch, Route, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { YearProvider } from "@/components/year-provider";
import { AddButton, TabBar } from "@/components/app-shell";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { useHabits } from "@/lib/useHabits";
import NotFound from "@/pages/not-found";
import TodayPage from "@/pages/today";
import PeriodPage from "@/pages/period";
import HabitDetailPage from "@/pages/habit-detail";
import SettingsPage from "@/pages/settings";

// When the app comes back to the foreground on a new day, reload so
// "today" and the grades are current.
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

function ScrollToTopOnNavigate() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);
  return null;
}

function AddHabit() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const { categories, createHabit } = useHabits();

  if (location === "/settings" || location.startsWith("/habits/")) return null;

  const defaultType = location.startsWith("/weekly") ? "weekly" : location.startsWith("/monthly") ? "monthly" : "daily";

  return (
    <>
      {!open && <AddButton onClick={() => setOpen(true)} />}
      <HabitFormDialog
        open={open}
        onOpenChange={setOpen}
        onSubmit={(data) => createHabit.mutate(data, { onSuccess: () => setOpen(false) })}
        categories={categories}
        defaultType={defaultType}
        isLoading={createHabit.isPending}
      />
    </>
  );
}

function Shell() {
  useRefreshOnResume();
  return (
    <YearProvider>
      <ScrollToTopOnNavigate />
      <Switch>
        <Route path="/" component={TodayPage} />
        <Route path="/daily">{() => <PeriodPage key="daily" type="daily" />}</Route>
        <Route path="/weekly">{() => <PeriodPage key="weekly" type="weekly" />}</Route>
        <Route path="/monthly">{() => <PeriodPage key="monthly" type="monthly" />}</Route>
        <Route path="/habits/:id">{(params) => <HabitDetailPage habitId={params.id} />}</Route>
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
      <AddHabit />
      <TabBar />
    </YearProvider>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="habit-tracker-theme">
        <TooltipProvider>
          <Toaster />
          <Router hook={useHashLocation}>
            <Shell />
          </Router>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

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
import { isPausedNow } from "@/lib/periods";
import { openHabitEditor, requestDeleteHabit, useDeleteTarget, useHabitEditorTarget } from "@/lib/habitEditor";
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
import NotFound from "@/pages/not-found";
import TodayPage from "@/pages/today";
import PeriodPage from "@/pages/period";
import HabitDetailPage from "@/pages/habit-detail";
import SettingsPage from "@/pages/settings";
import ReorderPage from "@/pages/reorder";
import ReviewPage from "@/pages/review";
import { useAppBadge } from "@/lib/badge";
import { AchievementWatcher } from "@/components/coach";
import { applyAccent, applyAppIcon } from "@/lib/themes";
import { AmountSheet } from "@/components/amount-sheet";
import { WriteInSheet } from "@/components/write-in-sheet";
import { RatingBar } from "@/components/rating-bar";
import { Welcome } from "@/components/welcome";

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

  if (["/settings", "/review"].includes(location) || location.startsWith("/habits/") || location.startsWith("/reorder")) return null;

  const defaultType = location.startsWith("/weekly") ? "weekly" : location.startsWith("/monthly") ? "monthly" : location.startsWith("/quarterly") ? "quarterly" : "daily";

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

/** The edit sheet that opens when you press and hold a habit anywhere. */
function HabitEditor() {
  const id = useHabitEditorTarget();
  const [location, navigate] = useLocation();
  const { habits, categories, updateHabit, deleteHabit, pauseHabit } = useHabits();
  const habit = id ? habits.find((h) => h.id === id) ?? null : null;
  const paused = habit ? isPausedNow(habit) : false;
  const close = () => openHabitEditor(null);
  const detailsHref = habit ? `/habits/${habit.id}` : undefined;

  return (
    <HabitFormDialog
      open={!!habit}
      onOpenChange={(o) => !o && close()}
      habit={habit}
      categories={categories}
      isLoading={updateHabit.isPending}
      onSubmit={(data) => habit && updateHabit.mutate({ id: habit.id, data }, { onSuccess: close })}
      onDelete={() =>
        habit &&
        deleteHabit.mutate(habit.id, {
          onSuccess: () => {
            close();
            if (location === detailsHref) navigate(`/${habit.type}`);
          },
        })
      }
      detailsHref={location === detailsHref ? undefined : detailsHref}
      paused={paused}
      onPauseToggle={() => {
        if (!habit) return;
        pauseHabit(habit, !paused);
        close();
      }}
    />
  );
}

/** Confirmation before deleting a habit from a swipe. */
function DeleteHabitConfirm() {
  const id = useDeleteTarget();
  const { habits, deleteHabit } = useHabits();
  const habit = id ? habits.find((h) => h.id === id) : undefined;
  return (
    <AlertDialog open={!!habit} onOpenChange={(o) => !o && requestDeleteHabit(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete “{habit?.emoji} {habit?.title}”?
          </AlertDialogTitle>
          <AlertDialogDescription>This removes the habit and all of its check-offs. It can't be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => habit && deleteHabit.mutate(habit.id)}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            data-testid="button-confirm-delete"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Keep the accent colour and icon in step with the saved profile (e.g. after restoring a backup). */
function useSavedLook() {
  const { profile } = useHabits();
  useEffect(() => {
    if (!profile) return;
    applyAccent(profile.accent);
    applyAppIcon(profile.appIcon);
  }, [profile?.accent, profile?.appIcon]);
}

function Shell() {
  useRefreshOnResume();
  useAppBadge();
  useSavedLook();
  return (
    <YearProvider>
      <ScrollToTopOnNavigate />
      <Switch>
        <Route path="/" component={TodayPage} />
        <Route path="/daily">{() => <PeriodPage key="daily" type="daily" />}</Route>
        <Route path="/weekly">{() => <PeriodPage key="weekly" type="weekly" />}</Route>
        <Route path="/monthly">{() => <PeriodPage key="monthly" type="monthly" />}</Route>
        <Route path="/quarterly">{() => <PeriodPage key="quarterly" type="quarterly" />}</Route>
        <Route path="/habits/:id">{(params) => <HabitDetailPage habitId={params.id} />}</Route>
        <Route path="/settings" component={SettingsPage} />
        <Route path="/reorder">{() => <ReorderPage />}</Route>
        <Route path="/reorder/:type">{(params) => <ReorderPage initial={params.type} />}</Route>
        <Route path="/review" component={ReviewPage} />
        <Route component={NotFound} />
      </Switch>
      <AddHabit />
      <HabitEditor />
      <DeleteHabitConfirm />
      <AchievementWatcher />
      <AmountSheet />
      <WriteInSheet />
      <RatingBar />
      <Welcome />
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

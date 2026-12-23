import { useEffect, useState } from "react";
import { BookOpen, Minus, Pause, Play, Plus, Timer, X } from "lucide-react";
import { dayOneEntry, openDayOne } from "@/lib/dayOne";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useHabits } from "@/lib/useHabits";
import { amountOn, compactAmount, periodFromKey, periodKeyFor } from "@/lib/periods";
import { cancelTimer, closeAmount, formatElapsed, isTimed, openAmount, startTimer, stopTimer, useAmountTarget, useTimer } from "@/lib/amount";

/** A quick-add step that suits the goal: 1 for 8 glasses, 5 for 30 minutes, 250 for 2000 ml. */
function stepFor(target: number) {
  if (target <= 20) return 1;
  if (target <= 60) return 5;
  if (target <= 200) return 10;
  if (target <= 1000) return 50;
  return 250;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** Sheet for logging an amount ("5 of 8 glasses") or timing minutes. */
export function AmountSheet() {
  const target = useAmountTarget();
  const timer = useTimer();
  const { habits, setAmount } = useHabits();
  const habit = target ? habits.find((h) => h.id === target.habitId) : undefined;
  const key = target?.key ?? "";
  const saved = habit ? amountOn(habit, key) : 0;
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [habit?.id, key, saved]);

  const running = !!timer && timer.habitId === habit?.id && timer.key === key;
  const now = useNow(running);
  if (!habit?.amount) return <Dialog open={false} />;

  const goal = habit.amount.target;
  const unit = habit.amount.unit;
  const step = stepFor(goal);
  const timed = isTimed(unit);
  // The current day/week/month: the timer only runs for now, not for past periods.
  const isToday = key === periodKeyFor(habit.type, new Date());
  const periodText = isToday
    ? habit.type === "daily"
      ? "Today"
      : `This ${habit.type === "weekly" ? "week" : habit.type === "monthly" ? "month" : "quarter"}`
    : habit.type === "daily"
      ? periodFromKey("daily", key).start.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })
      : periodFromKey(habit.type, key).label;
  const pct = Math.min(1, value / goal);

  const commit = (v: number) => {
    const next = Math.max(0, Math.round(v * 10) / 10);
    setValue(next);
    setAmount(habit, key, next);
  };

  const stop = () => {
    const r = stopTimer();
    if (r) commit(value + r.minutes);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && closeAmount()}>
      <DialogSheetContent>
        <DialogHeader className="text-center">
          <DialogTitle className="text-xl">
            {habit.emoji} {habit.title}
          </DialogTitle>
          <DialogDescription>
            {periodText} · goal {goal} {unit}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => commit(value - step)}
            disabled={value <= 0}
            className="pressable flex h-14 w-14 items-center justify-center rounded-full bg-muted disabled:opacity-40"
            aria-label={`Minus ${step}`}
            data-testid="button-amount-minus"
          >
            <Minus className="h-6 w-6" />
          </button>
          <div className="relative flex h-32 w-32 items-center justify-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
              <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                className="stroke-primary transition-[stroke-dashoffset] duration-300"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={2 * Math.PI * 52 * (1 - pct)}
              />
            </svg>
            <div className="text-center">
              <p className="tabular text-3xl font-bold leading-none" data-testid="text-amount-value">
                {compactAmount(value)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                of {compactAmount(goal)} {unit}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => commit(value + step)}
            className="pressable flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground"
            aria-label={`Plus ${step}`}
            data-testid="button-amount-plus"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>

        {timed && isToday && (
          <div className="mt-5 flex items-center justify-center gap-2">
            {running ? (
              <>
                <Button className="h-11 rounded-full px-5" onClick={stop} data-testid="button-timer-stop">
                  <Pause className="mr-1.5 h-4 w-4" /> Stop · {formatElapsed(now - timer!.startedAt)}
                </Button>
                <Button variant="ghost" size="icon" className="rounded-full" onClick={cancelTimer} aria-label="Discard timer" data-testid="button-timer-cancel">
                  <X className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => startTimer(habit.id, key)} disabled={!!timer} data-testid="button-timer-start">
                <Play className="mr-1.5 h-4 w-4" /> {timer ? "Another timer is running" : "Start timer"}
              </Button>
            )}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" className="h-12 rounded-2xl" onClick={() => commit(0)} disabled={value === 0} data-testid="button-amount-clear">
            Clear
          </Button>
          <Button
            className="h-12 rounded-2xl font-semibold"
            onClick={() => {
              if (value < goal) commit(goal);
              closeAmount();
            }}
            data-testid="button-amount-done"
          >
            {value >= goal ? "Done" : "Mark complete"}
          </Button>
        </div>
        {habit.dayOne && (
          <Button
            variant="ghost"
            className="mt-2 h-11 w-full rounded-2xl text-primary"
            onClick={() => openDayOne(dayOneEntry(habit, `${compactAmount(value)} of ${compactAmount(goal)} ${unit}`))}
            data-testid="button-amount-dayone"
          >
            <BookOpen className="mr-2 h-4 w-4" /> Open Day One
          </Button>
        )}
      </DialogSheetContent>
    </Dialog>
  );
}

/** A small bar on Today while a timer is running, so you can find your way back to it. */
export function TimerBanner() {
  const timer = useTimer();
  const { habits } = useHabits();
  const now = useNow(!!timer);
  const habit = timer ? habits.find((h) => h.id === timer.habitId) : undefined;
  if (!timer || !habit) return null;
  return (
    <button
      type="button"
      onClick={() => openAmount(habit.id, timer.key)}
      className="pressable mt-4 flex w-full items-center gap-2.5 rounded-2xl bg-primary px-4 py-3 text-left text-primary-foreground shadow-sm"
      data-testid="banner-timer"
    >
      <Timer className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        {habit.emoji} {habit.title}
      </span>
      <span className="tabular text-sm font-bold">{formatElapsed(now - timer.startedAt)}</span>
    </button>
  );
}

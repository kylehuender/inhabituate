import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, ChevronRight, Flame, MoreHorizontal, Pencil, SkipForward, Trash2, Trophy, CheckCheck } from "lucide-react";
import { PageBody, PageHeader, SectionTitle, YearPill } from "@/components/app-shell";
import { GradeRing } from "@/components/grade-ring";
import { HabitIcon } from "@/components/habit-row";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useYear } from "@/components/year-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useHabits } from "@/lib/useHabits";
import { gradeHex } from "@/lib/gradeUtils";
import { cn } from "@/lib/utils";
import {
  createdKey,
  dateKey,
  habitStreaks,
  habitYearStat,
  makeStat,
  periodFor,
  periodsInYear,
  unitName,
  type Period,
} from "@/lib/periods";
import type { HabitWithCompletions } from "@shared/schema";

const TYPE_LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const;
const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export default function HabitDetailPage({ habitId }: { habitId: string }) {
  const now = new Date();
  const [, navigate] = useLocation();
  const { selectedYear } = useYear();
  const { habits, categories, curve, skippedByType, toggle, updateHabit, deleteHabit, isLoading } = useHabits();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const habit = habits.find((h) => h.id === habitId);

  if (isLoading) {
    return (
      <PageBody className="pt-16">
        <Skeleton className="h-48 w-full rounded-2xl" />
      </PageBody>
    );
  }

  if (!habit) {
    return (
      <>
        <PageHeader back={{ href: "/", label: "Today" }} />
        <PageBody>
          <p className="py-16 text-center text-muted-foreground">This habit no longer exists.</p>
        </PageBody>
      </>
    );
  }

  const skipped = skippedByType[habit.type];
  const yearStat = habitYearStat(habit, selectedYear, skipped, curve, now);
  const streaks = habitStreaks(habit, skipped, now);
  const unit = (n: number) => unitName(habit.type, n);

  return (
    <>
      <PageHeader
        back={{ href: `/${habit.type}`, label: TYPE_LABEL[habit.type] }}
        right={
          <>
            <YearPill />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-card shadow-sm ring-1 ring-border/70" aria-label="Habit options" data-testid="button-habit-menu">
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => setEditing(true)} data-testid="button-edit-habit">
                  <Pencil className="mr-2 h-4 w-4" /> Edit habit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive" data-testid="button-delete-habit">
                  <Trash2 className="mr-2 h-4 w-4" /> Delete habit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
      <PageBody>
        <div className="animate-rise-in flex items-center gap-4">
          <HabitIcon habit={habit} size={64} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-tight" data-testid="text-habit-title">
              {habit.title}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-medium">
              <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{TYPE_LABEL[habit.type]}</span>
              {habit.category && (
                <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: `${habit.category.color}1F`, color: habit.category.color }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: habit.category.color }} />
                  {habit.category.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <section className="mt-5 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
          <div className="flex items-center gap-4">
            <GradeRing percentage={yearStat.pct} size={96} empty={yearStat.total === 0} />
            <div className="grid flex-1 grid-cols-1 gap-2.5">
              <Stat icon={<Flame className="h-4 w-4 text-orange-500" />} label="Current streak" value={`${streaks.current} ${unit(streaks.current)}`} />
              <Stat icon={<Trophy className="h-4 w-4 text-amber-500" />} label="Best streak" value={`${streaks.best} ${unit(streaks.best)}`} />
              <Stat
                icon={<CheckCheck className="h-4 w-4 text-primary" />}
                label={`${selectedYear} so far`}
                value={`${yearStat.completed} of ${yearStat.total}`}
              />
            </div>
          </div>
        </section>

        {selectedYear > now.getFullYear() ? (
          <p className="mt-6 rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground ring-1 ring-border/50">
            {selectedYear} hasn't started yet.
          </p>
        ) : habit.type === "daily" ? (
          <DailyHistory habit={habit} year={selectedYear} skipped={skipped} now={now} onToggle={(k, v) => toggle(habit.id, k, v)} curve={curve} />
        ) : (
          <PeriodHistory habit={habit} year={selectedYear} skipped={skipped} now={now} onToggle={(k, v) => toggle(habit.id, k, v)} />
        )}

        <Legend />
      </PageBody>

      <HabitFormDialog
        open={editing}
        onOpenChange={setEditing}
        onSubmit={(data) => updateHabit.mutate({ id: habit.id, data }, { onSuccess: () => setEditing(false) })}
        categories={categories}
        habit={habit}
        isLoading={updateHabit.isPending}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{habit.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the habit and all of its check-offs. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteHabit.mutate(habit.id, { onSuccess: () => navigate(`/${habit.type}`) })}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">{icon}</span>
      <div className="min-w-0 leading-tight">
        <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
        <p className="tabular text-[15px] font-semibold">{value}</p>
      </div>
    </div>
  );
}

type CellState = "done" | "missed" | "skipped" | "future" | "inactive";

function cellState(habit: HabitWithCompletions, key: string, done: Set<string>, skipped: Set<string>, currentKey: string, startKey: string): CellState {
  if (key < startKey) return "inactive";
  if (key > currentKey) return "future";
  if (skipped.has(key)) return "skipped";
  return done.has(key) ? "done" : "missed";
}

function Cell({ state, label, isNow, onClick, size = 40 }: { state: CellState; label: string; isNow: boolean; onClick?: () => void; size?: number }) {
  const canTap = state === "done" || state === "missed";
  return (
    <button
      type="button"
      disabled={!canTap}
      onClick={onClick}
      className={cn(
        "pressable tabular flex items-center justify-center rounded-full text-[13px] font-semibold transition-colors",
        state === "done" && "bg-primary text-primary-foreground",
        state === "missed" && "bg-muted text-foreground/70",
        state === "skipped" && "border border-dashed border-muted-foreground/40 text-muted-foreground",
        (state === "future" || state === "inactive") && "text-muted-foreground/35",
        isNow && state !== "done" && "ring-2 ring-primary ring-offset-2 ring-offset-card",
      )}
      style={{ width: size, height: size }}
      aria-label={`${label}: ${state}`}
    >
      {state === "skipped" ? <SkipForward className="h-3.5 w-3.5" /> : label}
    </button>
  );
}

function useDoneSet(habit: HabitWithCompletions) {
  return useMemo(() => new Set(habit.completions.filter((c) => c.completed).map((c) => c.date)), [habit.completions]);
}

/** Month calendar (tap past days to fix them) plus a by-month summary. */
function DailyHistory({
  habit,
  year,
  skipped,
  now,
  onToggle,
  curve,
}: {
  habit: HabitWithCompletions;
  year: number;
  skipped: Set<string>;
  now: Date;
  onToggle: (key: string, next: boolean) => void;
  curve: { enabled: boolean; value: number };
}) {
  const done = useDoneSet(habit);
  const [month, setMonth] = useState(() => (year === now.getFullYear() ? now.getMonth() : year < now.getFullYear() ? 11 : 0));
  const currentKey = dateKey(now);
  const startKey = createdKey(habit);

  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => dateKey(new Date(year, month, i + 1)))];

  const byMonth = Array.from({ length: 12 }, (_, m) => {
    let total = 0;
    let completed = 0;
    const n = new Date(year, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const k = dateKey(new Date(year, m, d));
      const st = cellState(habit, k, done, skipped, currentKey, startKey);
      if (st === "done" || st === "missed") total++;
      if (st === "done") completed++;
    }
    return makeStat(completed, total, curve);
  });

  return (
    <>
      <SectionTitle>History</SectionTitle>
      <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="pressable rounded-full p-1.5 text-muted-foreground disabled:opacity-30" onClick={() => setMonth((m) => m - 1)} disabled={month === 0} aria-label="Previous month">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p className="font-semibold">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
          <button type="button" className="pressable rounded-full p-1.5 text-muted-foreground disabled:opacity-30" onClick={() => setMonth((m) => m + 1)} disabled={month === 11} aria-label="Next month">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-7 justify-items-center gap-y-1.5">
          {WEEKDAY_LETTERS.map((d, i) => (
            <span key={i} className="pb-1 text-[11px] font-semibold text-muted-foreground">
              {d}
            </span>
          ))}
          {cells.map((k, i) =>
            k ? (
              <Cell
                key={k}
                label={String(Number(k.slice(8)))}
                state={cellState(habit, k, done, skipped, currentKey, startKey)}
                isNow={k === currentKey}
                onClick={() => onToggle(k, !done.has(k))}
              />
            ) : (
              <span key={`e${i}`} />
            ),
          )}
        </div>
      </section>

      <SectionTitle>By month</SectionTitle>
      <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
        <div className="flex h-28 items-end justify-between gap-1.5">
          {byMonth.map((s, m) => (
            <button key={m} type="button" onClick={() => setMonth(m)} className="pressable flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex w-full flex-1 items-end overflow-hidden rounded-md bg-muted">
                <div className="w-full rounded-md transition-[height] duration-500" style={{ height: s.total ? `${Math.max(4, s.pct)}%` : 0, backgroundColor: gradeHex(s.pct) }} />
              </div>
              <span className={cn("text-[10px] font-medium", m === month ? "text-foreground" : "text-muted-foreground")}>
                {new Date(year, m, 1).toLocaleDateString(undefined, { month: "narrow" })}
              </span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

/** Every week (or month) of the year as a tappable chip. */
function PeriodHistory({
  habit,
  year,
  skipped,
  now,
  onToggle,
}: {
  habit: HabitWithCompletions;
  year: number;
  skipped: Set<string>;
  now: Date;
  onToggle: (key: string, next: boolean) => void;
}) {
  const done = useDoneSet(habit);
  const periods: Period[] = periodsInYear(habit.type, year);
  const currentKey = periodFor(habit.type, now).key;
  const startKey = createdKey(habit);
  return (
    <>
      <SectionTitle>{year} history</SectionTitle>
      <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
        <div className={cn("grid justify-items-center gap-2", habit.type === "weekly" ? "grid-cols-7" : "grid-cols-4")}>
          {periods.map((p) => (
            <div key={p.key} className="flex flex-col items-center gap-1">
              <Cell
                label={habit.type === "weekly" ? String(Number(p.key.slice(6))) : p.short}
                state={cellState(habit, p.key, done, skipped, currentKey, startKey)}
                isNow={p.key === currentKey}
                onClick={() => onToggle(p.key, !done.has(p.key))}
                size={habit.type === "weekly" ? 38 : 56}
              />
            </div>
          ))}
        </div>
        {habit.type === "weekly" && <p className="mt-3 text-center text-[11px] text-muted-foreground">Numbers are week numbers. Weeks run Monday to Sunday.</p>}
      </section>
    </>
  );
}

function Legend() {
  return (
    <div className="mt-4 flex items-center justify-center gap-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-primary" /> Done</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-muted ring-1 ring-border" /> Missed</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-dashed border-muted-foreground/50" /> Skipped</span>
    </div>
  );
}

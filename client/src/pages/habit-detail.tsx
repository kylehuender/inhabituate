import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, ChevronRight, Flame, Pause, Pencil, Play, SkipForward, Trophy, CheckCheck, Gauge } from "lucide-react";
import { RatingChip, ratingColor } from "@/components/rating-bar";
import { askRating } from "@/lib/rating";
import { PageBody, PageHeader, SectionTitle, YearPill } from "@/components/app-shell";
import { GradeRing } from "@/components/grade-ring";
import { HabitIcon } from "@/components/habit-row";
import { HabitFormDialog } from "@/components/habit-form-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useYear } from "@/components/year-provider";
import { YearHeatmap } from "@/components/heatmap";
import { useHabits } from "@/lib/useHabits";
import { commitTo, saveCoach, useCoach } from "@/lib/useCoach";
import { recentRecord, suggestionsFor } from "@/lib/coach";
import { gradeHex } from "@/lib/gradeUtils";
import { cn } from "@/lib/utils";
import {
  createdKey,
  dateKey,
  habitStreaks,
  habitYearStat,
  isDone,
  isPausedNow,
  isScheduled,
  makeStat,
  parseDateKey,
  periodFor,
  progressIn,
  scheduleLabel,
  periodsInYear,
  amountOn,
  isNoChance,
  periodFromKey as periodOf,
  isMissedOn,
  creditFor,
  showedUp,
  RATING_LABELS,
  unitName,
  type Period,
} from "@/lib/periods";
import type { HabitWithCompletions } from "@shared/schema";

const TYPE_LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" } as const;
const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export default function HabitDetailPage({ habitId }: { habitId: string }) {
  const now = new Date();
  const [, navigate] = useLocation();
  const { selectedYear } = useYear();
  const { habits, categories, curve, skippedByType, toggle, tap, updateHabit, deleteHabit, pauseHabit, patchHabit, isLoading } = useHabits();
  const coach = useCoach();
  const [editing, setEditing] = useState(false);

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
  const paused = isPausedNow(habit, now);
  const record = recentRecord(habit, skippedByType, now);
  const dismissedOn = coach.state.dismissed?.[habit.id];
  const dismissedRecently = !!dismissedOn && (now.getTime() - parseDateKey(dismissedOn).getTime()) / 86400000 < 30;
  const showSuggestion = !paused && !dismissedRecently && coach.struggling.some((h) => h.id === habit.id);
  const openPause = habit.pauses?.find((p) => p.to === null || p.to >= dateKey(now));
  const pausedSince = openPause ? parseDateKey(openPause.from).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;

  return (
    <>
      <PageHeader
        back={{ href: `/${habit.type}`, label: TYPE_LABEL[habit.type] }}
        right={
          <>
            <YearPill />
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold shadow-sm ring-1 ring-border/70"
              data-testid="button-edit-habit"
            >
              <Pencil className="h-4 w-4" /> Edit
            </button>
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
              {scheduleLabel(habit) && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground" data-testid="text-schedule">
                  {scheduleLabel(habit)}
                </span>
              )}
              {habit.amount && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground" data-testid="text-amount-goal">
                  {habit.amount.target} {habit.amount.unit} a day
                </span>
              )}
              {habit.timeOfDay && (
                <span className="rounded-full bg-muted px-2 py-0.5 capitalize text-muted-foreground">{habit.timeOfDay}</span>
              )}
              {habit.after && habits.find((h) => h.id === habit.after) && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                  After {habits.find((h) => h.id === habit.after)!.title}
                </span>
              )}
              {habit.category && (
                <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: `${habit.category.color}1F`, color: habit.category.color }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: habit.category.color }} />
                  {habit.category.name}
                </span>
              )}
            </div>
          </div>
        </div>

        {habit.description && (
          <p className="mt-3 text-[15px] leading-relaxed text-foreground/85" data-testid="text-habit-description">
            {habit.description}
          </p>
        )}

        {(() => {
          const k = periodFor(habit.type, new Date()).key;
          if (habit.type === "monthly" || habit.type === "quarterly" || !isScheduled(habit, k)) return null;
          const on = !!coach.state.commitments?.some((c) => c.habitId === habit.id && c.key === k);
          const done = isDone(habit, k);
          if (done && !on) return null;
          const when = habit.type === "daily" ? "today" : "this week";
          return (
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-border/50" data-testid="card-detail-commit">
              <span className="text-xl">🤝</span>
              <span className="min-w-0 flex-1 text-sm">
                {on ? (done ? `Commitment kept ${when}.` : `You've committed to this ${when}.`) : `Commit to doing this ${when}?`}
              </span>
              {!done && (
                <button
                  type="button"
                  onClick={() => commitTo(habit.id, k, !on)}
                  className={on ? "pressable text-[13px] font-medium text-muted-foreground" : "pressable rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-primary-foreground"}
                  data-testid="button-detail-commit"
                >
                  {on ? "Take back" : "I commit"}
                </button>
              )}
            </div>
          );
        })()}

        {habit.why && (
          <p className="mt-3 rounded-2xl bg-card px-4 py-3 text-sm italic text-muted-foreground ring-1 ring-border/50" data-testid="text-why">
            “{habit.why}”
          </p>
        )}

        {showSuggestion && (
          <section className="mt-4 rounded-2xl bg-orange-500/10 p-4 ring-1 ring-orange-500/25" data-testid="card-suggestion">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-700 dark:text-orange-300">Coach</p>
            <p className="text-[15px] font-semibold">This one's been tough lately</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {record.done} of the last {record.due} {unitName(habit.type, record.due)}. A smaller goal you actually hit builds the habit faster than a big one you miss.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestionsFor(habit).map((sg) => (
                <button
                  key={sg.id}
                  type="button"
                  onClick={() => (sg.patch === "pause" ? pauseHabit(habit, true) : patchHabit.mutate({ id: habit.id, patch: sg.patch }))}
                  className="pressable rounded-xl bg-card px-3 py-2 text-left ring-1 ring-border"
                  data-testid={`suggestion-${sg.id}`}
                >
                  <span className="block text-sm font-semibold">{sg.label}</span>
                  <span className="block text-[11px] text-muted-foreground">{sg.detail}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => saveCoach({ dismissed: { ...(coach.state.dismissed ?? {}), [habit.id]: dateKey(now) } })}
              className="mt-2.5 text-[13px] font-medium text-muted-foreground"
              data-testid="button-dismiss-suggestion"
            >
              Keep it as is
            </button>
          </section>
        )}

        {paused ? (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-amber-500/10 p-3.5 ring-1 ring-amber-500/25" data-testid="banner-paused">
            <Pause className="h-5 w-5 shrink-0 text-amber-600" />
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">Paused</span>
              {pausedSince && <span className="text-muted-foreground"> since {pausedSince}</span>}
              <span className="block text-xs text-muted-foreground">It's hidden from your lists and doesn't count toward grades.</span>
            </p>
            <button
              type="button"
              onClick={() => pauseHabit(habit, false)}
              className="pressable inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground"
              data-testid="button-resume-habit"
            >
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => pauseHabit(habit, true)}
            className="pressable mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground"
            data-testid="button-pause-habit"
          >
            <Pause className="h-3.5 w-3.5" /> Pause this habit
          </button>
        )}

        <section className="mt-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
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
              {habit.rate && (
                <Stat
                  icon={<Gauge className="h-4 w-4 text-sky-600" />}
                  label="Showed up"
                  value={(() => {
                    const su = showedUp(habit, `${selectedYear}`, `${selectedYear}~`);
                    return su.count ? `${su.avg} / 7 · ${RATING_LABELS[Math.round(su.avg) - 1]}` : "Not rated yet";
                  })()}
                />
              )}
            </div>
          </div>
        </section>

        {selectedYear > now.getFullYear() ? (
          <p className="mt-6 rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground ring-1 ring-border/50">
            {selectedYear} hasn't started yet.
          </p>
        ) : habit.type === "daily" ? (
          <>
            <DailyHistory
              habit={habit}
              year={selectedYear}
              skipped={skipped}
              now={now}
              onToggle={(k, v) => (habit.amount ? tap(habit, k) : toggle(habit.id, k, v))}
              curve={curve}
            />
            <WriteInHistory habit={habit} />
            <RatingHistory habit={habit} />

            <SectionTitle>Year at a glance</SectionTitle>
            <YearHeatmap
              year={selectedYear}
              testId="heatmap-habit"
              valueFor={(k) => {
                const st = cellState(habit, k, skipped, dateKey(now));
                if (st === "future") return "future";
                if (st === "inactive") return "off";
                if (st === "skipped") return "skipped";
                if (habit.amount) return Math.min(1, amountOn(habit, k) / habit.amount.target);
                return st === "done" ? 1 : 0;
              }}
            />
          </>
        ) : (
          <>
            <PeriodHistory habit={habit} year={selectedYear} skipped={skipped} now={now} onTap={(k) => tap(habit, k)} />
            <WriteInHistory habit={habit} />
            <RatingHistory habit={habit} />
          </>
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
        onDelete={() => deleteHabit.mutate(habit.id, { onSuccess: () => navigate(`/${habit.type}`) })}
        paused={paused}
        onPauseToggle={() => {
          pauseHabit(habit, !paused);
          setEditing(false);
        }}
      />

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

function cellState(habit: HabitWithCompletions, key: string, skipped: Set<string>, currentKey: string): CellState {
  if (key > currentKey) return "future";
  if (isNoChance(habit, key)) return "skipped";
  if (!isScheduled(habit, key)) return "inactive";
  if (skipped.has(key)) return "skipped";
  return isDone(habit, key) ? "done" : "missed";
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
  const [month, setMonth] = useState(() => (year === now.getFullYear() ? now.getMonth() : year < now.getFullYear() ? 11 : 0));
  const currentKey = dateKey(now);

  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => dateKey(new Date(year, month, i + 1)))];

  const byMonth = Array.from({ length: 12 }, (_, m) => {
    let total = 0;
    let completed = 0;
    let score = 0;
    const n = new Date(year, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const k = dateKey(new Date(year, m, d));
      const st = cellState(habit, k, skipped, currentKey);
      if (k === currentKey && st === "missed" && !isMissedOn(habit, k)) continue; // today still in progress
      if (st === "done" || st === "missed") total++;
      if (st === "done") {
        completed++;
        score += creditFor(habit, k);
      }
    }
    return makeStat(completed, total, curve, score);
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
                state={cellState(habit, k, skipped, currentKey)}
                isNow={k === currentKey}
                onClick={() => onToggle(k, !isDone(habit, k))}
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
  onTap,
}: {
  habit: HabitWithCompletions;
  year: number;
  skipped: Set<string>;
  now: Date;
  onTap: (key: string) => void;
}) {
  const periods: Period[] = periodsInYear(habit.type, year);
  const currentKey = periodFor(habit.type, now).key;
  const target = habit.type === "weekly" ? progressIn(habit, currentKey).target : 1;
  return (
    <>
      <SectionTitle>{year} history</SectionTitle>
      <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50">
        <div className={cn("grid justify-items-center gap-2", habit.type === "weekly" ? "grid-cols-7" : "grid-cols-4")}>
          {periods.map((p) => (
            <div key={p.key} className="flex flex-col items-center gap-1">
              <Cell
                label={habit.type === "weekly" ? String(Number(p.key.slice(6))) : p.short}
                state={cellState(habit, p.key, skipped, currentKey)}
                isNow={p.key === currentKey}
                onClick={() => onTap(p.key)}
                size={habit.type === "weekly" ? 38 : 56}
              />
              {target > 1 && p.key <= currentKey && isScheduled(habit, p.key) && (
                <span className="tabular -mt-0.5 text-[9px] font-semibold text-muted-foreground">
                  {progressIn(habit, p.key).count}/{target}
                </span>
              )}
            </div>
          ))}
        </div>
        {habit.type === "weekly" && (
          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            Numbers are week numbers. Weeks run Monday to Sunday.
            {target > 1 && " Tap a past week to add a day; once it's complete, a tap clears it."}
          </p>
        )}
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

/** Past answers of a write-in habit, newest first. */
/** Recent "how you showed up" ratings; tap one to change it. */
function RatingHistory({ habit }: { habit: HabitWithCompletions }) {
  const [all, setAll] = useState(false);
  if (!habit.rate) return null;
  const done = habit.completions.filter((c) => c.completed).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!done.length) return null;
  const shown = all ? done : done.slice(0, 14);
  const last30 = done.slice(0, 30).filter((c) => c.rating);
  const avg = last30.length ? Math.round((last30.reduce((a, c) => a + c.rating!, 0) / last30.length) * 10) / 10 : 0;
  return (
    <>
      <SectionTitle right={last30.length ? `Recent average ${avg}` : undefined}>How you showed up</SectionTitle>
      <div className="rounded-2xl bg-card p-3 ring-1 ring-border/50" data-testid="rating-history">
        <div className="flex h-16 items-end gap-1">
          {[...done.slice(0, 30)].reverse().map((c) => (
            <span
              key={c.id}
              className="flex-1 rounded-t"
              style={{ height: c.rating ? `${(c.rating / 7) * 100}%` : "6%", backgroundColor: c.rating ? ratingColor(c.rating) : "hsl(var(--muted))" }}
              title={c.date}
            />
          ))}
        </div>
        <div className="mt-3 divide-y divide-border/60">
          {shown.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-muted-foreground">
                {habit.type === "daily"
                  ? periodOf("daily", c.date).start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
                  : periodOf(habit.type, c.date).label}
              </span>
              <RatingChip rating={c.rating} onClick={() => askRating(habit.id, c.date)} testId={`rating-chip-${c.date}`} />
            </div>
          ))}
        </div>
        {done.length > 14 && (
          <button type="button" onClick={() => setAll((v) => !v)} className="pressable w-full pt-1 text-[13px] font-medium text-primary">
            {all ? "Show fewer" : `Show all ${done.length}`}
          </button>
        )}
      </div>
    </>
  );
}

function WriteInHistory({ habit }: { habit: HabitWithCompletions }) {
  const [all, setAll] = useState(false);
  const entries = habit.completions.filter((c) => c.text).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!entries.length) return null;
  const shown = all ? entries : entries.slice(0, 5);
  return (
    <>
      <SectionTitle right={`${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}>Your answers</SectionTitle>
      <div className="space-y-2" data-testid="write-in-history">
        {shown.map((c) => (
          <div key={c.id} className="rounded-2xl bg-card px-4 py-3 ring-1 ring-border/50">
            <p className="text-xs font-medium text-muted-foreground">
              {habit.type === "daily"
                ? periodOf("daily", c.date).start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
                : periodOf(habit.type, c.date).label}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap text-[15px] leading-snug">{c.text}</p>
          </div>
        ))}
        {entries.length > 5 && (
          <button type="button" onClick={() => setAll((v) => !v)} className="pressable w-full py-1 text-[13px] font-medium text-primary">
            {all ? "Show fewer" : `Show all ${entries.length}`}
          </button>
        )}
      </div>
    </>
  );
}

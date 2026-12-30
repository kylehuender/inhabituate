import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight, LayoutGrid, List, SkipForward } from "lucide-react";
import { PageBody, PageHeader, SectionTitle, YearPill } from "@/components/app-shell";
import { GradeChip, GradeRing } from "@/components/grade-ring";
import { HabitRow, RowGroup } from "@/components/habit-row";
import { routineOrder } from "@/lib/routines";
import { Skeleton } from "@/components/ui/skeleton";
import { useYear } from "@/components/year-provider";
import { useHabits } from "@/lib/useHabits";
import { gradeHex } from "@/lib/gradeUtils";
import { takeFocusedPeriod } from "@/lib/periodFocus";
import { cn } from "@/lib/utils";
import {
  createdKey,
  habitYearStat,
  isDone,
  isPausedIn,
  isScheduled,
  isMissedOn,
  creditFor,
  isNoChance,
  makeStat,
  progressIn,
  periodFor,
  periodFromKey,
  periodsInYear,
  periodYear,
  shiftPeriod,
  type Period,
} from "@/lib/periods";
import HabitGridPage from "@/pages/habit-grid";
import { DayNote } from "@/components/day-note";
import type { HabitType } from "@shared/schema";

const TITLES: Record<HabitType, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" };
const UNIT: Record<HabitType, string> = { daily: "day", weekly: "week", monthly: "month", quarterly: "quarter" };
const VIEW_KEY = "inhabituate-period-view";

function defaultPeriod(type: HabitType, year: number, now: Date): Period {
  const cur = periodFor(type, now);
  const curYear = periodYear(cur);
  if (curYear === year) return cur;
  const all = periodsInYear(type, year);
  return year > curYear ? all[0] : all[all.length - 1];
}

export default function PeriodPage({ type }: { type: HabitType }) {
  const now = new Date();
  const { selectedYear, setSelectedYear } = useYear();
  const { habits, curve, skippedByType, tap, toggleSkip, markMissed, markNoChance, isLoading } = useHabits();
  const [view, setView] = useState<"list" | "grid">(() => (localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list"));

  const current = periodFor(type, now);
  const [sel, setSel] = useState<Period>(() => {
    const focused = takeFocusedPeriod(type);
    // Each visit opens on the current day/week/month (the year picker follows).
    return focused ? periodFromKey(type, focused) : current;
  });

  // Keep the year picker in step with the selected period.
  const prevYear = useRef(selectedYear);
  useEffect(() => {
    if (periodYear(sel) !== selectedYear) {
      prevYear.current = periodYear(sel);
      setSelectedYear(periodYear(sel));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (prevYear.current === selectedYear) return;
    prevYear.current = selectedYear;
    if (periodYear(sel) !== selectedYear) setSel(defaultPeriod(type, selectedYear, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear]);

  const go = (p: Period) => {
    setSel(p);
    if (periodYear(p) !== selectedYear) {
      prevYear.current = periodYear(p);
      setSelectedYear(periodYear(p));
    }
  };

  const list = useMemo(() => routineOrder(habits.filter((h) => h.type === type), habits), [habits, type]);
  const skipped = skippedByType[type];
  const statFor = (key: string) => {
    let total = 0;
    let completed = 0;
    let score = 0;
    for (const h of list) {
      if (!isScheduled(h, key) || h.bonus) continue;
      total++;
      if (isDone(h, key)) {
        completed++;
        score += creditFor(h, key);
      }
    }
    return makeStat(completed, total, curve, score);
  };

  /** Why a habit isn't due in the selected period, if it isn't. */
  const notDueReason = (h: (typeof list)[number]): string | null => {
    if (isScheduled(h, sel.key) || isNoChance(h, sel.key)) return null;
    if (sel.key < createdKey(h)) return `Added ${periodFromKey("daily", h.createdAt).label}`;
    if (isPausedIn(h, sel)) return "Paused";
    return `Not due on ${sel.start.toLocaleDateString(undefined, { weekday: "long" })}s`;
  };

  const periods = useMemo(() => periodsInYear(type, selectedYear), [type, selectedYear]);
  const isFuture = sel.key > current.key;
  const isSkipped = skipped.has(sel.key);
  const selStat = statFor(sel.key);

  const setViewMode = (v: "list" | "grid") => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  const viewToggle = (
    <div className="flex h-9 items-center rounded-full bg-card p-0.5 shadow-sm ring-1 ring-border/70" role="group" aria-label="View">
      {(["list", "grid"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => setViewMode(v)}
          aria-pressed={view === v}
          aria-label={v === "list" ? "Checklist view" : "Grid view"}
          data-testid={`button-view-${v}`}
          className={cn(
            "pressable flex h-8 w-9 items-center justify-center rounded-full",
            view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {v === "list" ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title={TITLES[type]}
        eyebrow={
          type === "monthly" || type === "quarterly" ? (
            <span className="inline-flex gap-3 normal-case tracking-normal">
              <Link href="/monthly" className={type === "monthly" ? "text-primary" : ""} data-testid="link-monthly">
                Monthly
              </Link>
              <Link href="/quarterly" className={type === "quarterly" ? "text-primary" : ""} data-testid="link-quarterly">
                Quarterly
              </Link>
            </span>
          ) : undefined
        }
        right={
          <>
            {viewToggle}
            <YearPill />
          </>
        }
      >
        {view === "list" && (
          <PeriodStrip type={type} periods={periods} selected={sel} current={current} statFor={statFor} skipped={skipped} onSelect={go} />
        )}
      </PageHeader>

      {view === "grid" ? (
        <div
          className="mx-auto max-w-xl px-2"
          style={{ height: "calc(100dvh - 150px - 64px - env(safe-area-inset-top) - env(safe-area-inset-bottom))" }}
        >
          <HabitGridPage type={type} title={TITLES[type]} embedded />
        </div>
      ) : (
        <PageBody>
          {isLoading ? (
            <Skeleton className="h-32 w-full rounded-2xl" />
          ) : (
            <>
              {/* Summary for the selected day/week/month */}
              <section className="animate-rise-in rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="card-period-summary">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => go(shiftPeriod(sel, -1))} className="pressable -ml-1 rounded-full p-1.5 text-muted-foreground" aria-label={`Previous ${UNIT[type]}`} data-testid="button-nav-prev">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="min-w-0 text-center">
                    <p className="truncate text-[17px] font-semibold" data-testid="text-period-label">
                      {type === "daily" ? sel.start.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : sel.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {type === "daily" ? sel.start.getFullYear() : sel.sub}
                      {sel.key === current.key && " · Now"}
                    </p>
                  </div>
                  <button type="button" onClick={() => go(shiftPeriod(sel, 1))} className="pressable -mr-1 rounded-full p-1.5 text-muted-foreground" aria-label={`Next ${UNIT[type]}`} data-testid="button-nav-next">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <GradeRing percentage={selStat.pct} size={72} empty={isFuture || isSkipped || selStat.total === 0} />
                  <div className="min-w-0 flex-1">
                    {isSkipped ? (
                      <p className="text-sm text-muted-foreground">This {UNIT[type]} is skipped and doesn't count toward any grade.</p>
                    ) : isFuture ? (
                      <p className="text-sm text-muted-foreground">This {UNIT[type]} hasn't started yet.</p>
                    ) : selStat.total === 0 ? (
                      <p className="text-sm text-muted-foreground">No {type} habits were active this {UNIT[type]}.</p>
                    ) : (
                      <>
                        <p className="tabular text-[15px] font-semibold">
                          {selStat.completed} of {selStat.total} done
                        </p>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{ width: `${(selStat.completed / selStat.total) * 100}%`, backgroundColor: gradeHex(selStat.pct) }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
                  {sel.key !== current.key ? (
                    <button type="button" onClick={() => go(current)} className="pressable text-[13px] font-medium text-primary" data-testid="button-nav-today">
                      Jump to {type === "daily" ? "today" : `this ${UNIT[type]}`}
                    </button>
                  ) : (
                    <span />
                  )}
                  {!isFuture && list.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleSkip(type, sel.key)}
                      className="pressable inline-flex items-center gap-1 text-[13px] font-medium text-muted-foreground"
                      data-testid="button-skip-period"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      {isSkipped ? `Count this ${UNIT[type]}` : `Skip this ${UNIT[type]}`}
                    </button>
                  )}
                </div>
              </section>

              {type === "daily" && !isFuture && <DayNote date={sel.key} className="mt-3" />}

              <SectionTitle right={`${selectedYear} grade`}>Habits</SectionTitle>
              {list.length === 0 ? (
                <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted-foreground ring-1 ring-border/50">
                  No {type} habits yet. Tap + to add one.
                </p>
              ) : (
                <RowGroup>
                  {list.map((h) => {
                    const reason = notDueReason(h);
                    const yearStat = habitYearStat(h, selectedYear, skipped, curve, now);
                    const done = isDone(h, sel.key);
                    const given = !done && isMissedOn(h, sel.key);
                    const noChance = !done && isNoChance(h, sel.key);
                    return (
                      <HabitRow
                        key={h.id}
                        habit={h}
                        checked={done}
                        disabled={isFuture || !!reason}
                        meta={
                          reason ??
                          (given ? (
                            <span className="font-medium text-orange-600" data-testid={`text-not-happening-${h.id}`}>
                              Hidden · counted as missed · tap to undo
                            </span>
                          ) : noChance ? (
                            <span className="font-medium text-sky-600" data-testid={`text-no-chance-${h.id}`}>
                              Skipped · tap to undo
                            </span>
                          ) : h.bonus ? (
                            <span className="text-amber-600">⭐ Bonus</span>
                          ) : undefined)
                        }
                        progress={progressIn(h, sel.key)}
                        onToggle={() => (given ? markMissed(h, sel.key, false) : noChance ? markNoChance(h, sel.key, false) : tap(h, sel.key))}
                        onMiss={!isFuture && !reason && !done && !given && !noChance ? () => markMissed(h, sel.key) : undefined}
                        onNoChance={!isFuture && !reason && !done && !given && !noChance ? () => markNoChance(h, sel.key) : undefined}
                        trailing={
                          <Link href={`/habits/${h.id}`} className="pressable rounded-full" aria-label={`${h.title} details`} data-testid={`link-habit-${h.id}`}>
                            <GradeChip percentage={yearStat.pct} empty={yearStat.total === 0} />
                          </Link>
                        }
                      />
                    );
                  })}
                </RowGroup>
              )}
              {list.length > 0 && (
                <p className="mt-2 px-1 text-xs text-muted-foreground">
                  Tap a habit to check it off. Swipe left to skip (doesn't count) or hide (counts as missed), right (or tap its grade) for stats, or hold to edit.{" "}
                  <Link href={`/reorder/${type}`} className="font-medium text-primary" data-testid="link-reorder-period">
                    Reorder
                  </Link>
                </p>
              )}
            </>
          )}
        </PageBody>
      )}
    </>
  );
}

/** Horizontally scrolling strip of every day/week/month in the year. */
function PeriodStrip({
  type,
  periods,
  selected,
  current,
  statFor,
  skipped,
  onSelect,
}: {
  type: HabitType;
  periods: Period[];
  selected: Period;
  current: Period;
  statFor: (key: string) => { pct: number; total: number; completed: number };
  skipped: Set<string>;
  onSelect: (p: Period) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-key="${selected.key}"]`);
    const box = ref.current;
    if (!el || !box) return;
    const target = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
    box.scrollTo({ left: target, behavior: box.dataset.ready ? "smooth" : "auto" });
    box.dataset.ready = "1";
  }, [selected.key, periods]);

  const width = type === "daily" ? 44 : type === "weekly" ? 64 : 56;

  return (
    <div ref={ref} className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1" data-testid="period-strip">
      {periods.map((p) => {
        const isSel = p.key === selected.key;
        const isNow = p.key === current.key;
        const future = p.key > current.key;
        const st = future ? null : statFor(p.key);
        const dot = !st || st.total === 0 ? null : skipped.has(p.key) ? "skip" : gradeHex(st.pct);
        const showMonth = type === "daily" && p.start.getDate() === 1;
        return (
          <button
            key={p.key}
            data-key={p.key}
            type="button"
            onClick={() => onSelect(p)}
            className={cn(
              "pressable relative flex shrink-0 flex-col items-center justify-center rounded-2xl py-2 transition-colors",
              isSel ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "bg-card ring-1 ring-border/60",
              !isSel && isNow && "ring-2 ring-primary",
              future && !isSel && "opacity-50",
            )}
            style={{ width }}
            aria-pressed={isSel}
            aria-label={p.label}
          >
            <span className={cn("text-[10px] font-semibold uppercase", isSel ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {type === "daily" ? (showMonth ? p.start.toLocaleDateString(undefined, { month: "short" }) : p.sub.slice(0, 2)) : type === "weekly" ? p.sub.split(" – ")[0] : "\u00a0"}
            </span>
            <span className="tabular text-[17px] font-bold leading-tight">{p.short}</span>
            <span
              className="mt-1 h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: dot === "skip" ? "hsl(var(--muted-foreground) / .4)" : dot ?? "transparent",
                boxShadow: isSel && dot ? "0 0 0 1.5px white" : undefined,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}

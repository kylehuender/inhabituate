import { useEffect, useMemo, useRef, useState } from "react";
import { CoachCard, FocusBanner, WeeklyRecapCard } from "@/components/coach";
import { ShareWeekButton } from "@/components/share-week";
import { AiLetterCard } from "@/components/ai-coach";
import { TimerBanner } from "@/components/amount-sheet";
import { useCoach } from "@/lib/useCoach";
import { currentTimeOfDay, groupByTime, routineOrder } from "@/lib/routines";
import { confetti } from "@/lib/confetti";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { ChevronDown, PartyPopper, Plus, Shuffle, SkipForward, Sparkles } from "lucide-react";
import { DayNote } from "@/components/day-note";
import { BackupReminder } from "@/components/backup-reminder";
import { HABIT_SUGGESTIONS, categoryIdFor, shuffle, unusedSuggestions } from "@/lib/habitSuggestions";
import { PageBody, PageHeader, SectionTitle } from "@/components/app-shell";
import { GradeRing } from "@/components/grade-ring";
import { HabitIcon, HabitRow, RowGroup } from "@/components/habit-row";
import { Skeleton } from "@/components/ui/skeleton";
import { useHabits } from "@/lib/useHabits";
import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { focusPeriod } from "@/lib/periodFocus";
import { cn } from "@/lib/utils";
import {
  bonusDone,
  daysLeft,
  isActiveIn,
  isDone,
  isDue,
  isMissedOn,
  isNoChance,
  unitName,
  type Stat,
  progressIn,
  wouldComplete,
  periodFor,
  periodStat,
  shiftPeriod,
  type Period,
} from "@/lib/periods";
import type { Category, HabitType, HabitWithCompletions } from "@shared/schema";
import { areaYearStat, groupByArea } from "@/lib/areas";
import { FocusAreaCard } from "@/components/focus-area";

function greeting(now: Date, name?: string | null) {
  const h = now.getHours();
  const part = h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}

export default function TodayPage() {
  const now = new Date();
  const { habits, profile, curve, skippedByType, tap, toggleSkip, isLoading } = useHabits();
  const coach = useCoach();

  const { data: overall } = useQuery<{ percentage: number }>({
    queryKey: ["/api/stats/overall", now.getFullYear()],
    queryFn: async () => (await fetch(`/api/stats/overall?year=${now.getFullYear()}`)).json(),
  });

  const day = periodFor("daily", now);
  const week = periodFor("weekly", now);
  const month = periodFor("monthly", now);
  const quarter = periodFor("quarterly", now);
  const { categories } = useHabits();
  const [groupMode, setGroupModeState] = useState<GroupMode>(() => (localStorage.getItem(GROUP_KEY) === "area" ? "area" : "time"));
  const setGroupMode = (m: GroupMode) => {
    setGroupModeState(m);
    localStorage.setItem(GROUP_KEY, m);
  };
  const hasAreas = categories.length > 0 && habits.some((h) => h.categoryId);

  const byType = useMemo(() => {
    const m: Record<HabitType, HabitWithCompletions[]> = { daily: [], weekly: [], monthly: [], quarterly: [] };
    for (const h of habits) m[h.type].push(h);
    return m;
  }, [habits]);

  // Due today (habits marked "didn't come up" stay listed so they can be undone).
  const daily = byType.daily.filter((h) => isDue(h, day.key));
  const todayBonus = bonusDone(daily, day.key);
  const todayStat = periodStat(daily, day.key, curve);
  const todaySkipped = skippedByType.daily.has(day.key);
  const hasYearData = (overall?.percentage ?? 0) > 0 || daily.length > 0;

  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <>
      <PageHeader eyebrow={dateLabel} title={greeting(now, profile?.firstName)} />
      <PageBody>
        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-3xl" />
        ) : (
          <>
            <p className="-mt-1 mb-3 px-1 text-[15px] leading-snug text-muted-foreground" data-testid="text-encouragement">
              {coach.line}
            </p>

            {/* Hero */}
            <section
              className="animate-rise-in relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-primary/20"
              style={{ background: "var(--hero-bg)" }}
              data-testid="card-today"
            >
              <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-white/75">Today so far</p>
                  {daily.length === 0 ? (
                    <p className="mt-2 text-base font-semibold">Add a daily habit to start your grade.</p>
                  ) : todaySkipped ? (
                    <>
                      <p className="mt-1 text-4xl font-bold">Skipped</p>
                      <p className="mt-1 text-sm text-white/80">Today won't count toward your grade.</p>
                    </>
                  ) : (
                    <>
                      <div className="mt-0.5 flex items-baseline gap-2">
                        <span className="text-5xl font-bold tracking-tight" data-testid="text-today-grade">
                          {calculateGrade(todayStat.pct)}
                        </span>
                        <span className="tabular text-lg font-semibold text-white/85">{todayStat.pct}%</span>
                      </div>
                      <p className="tabular mt-1 text-sm text-white/85" data-testid="text-today-count">
                        {todayStat.completed} of {todayStat.total} {daily.some((h) => h.bonus) ? "core " : ""}habits done
                        {todayBonus > 0 && <span className="font-semibold text-amber-200"> · +{todayBonus} bonus</span>}
                      </p>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
                        <div
                          className="h-full rounded-full bg-white transition-[width] duration-500 ease-out"
                          style={{ width: `${todayStat.total ? (todayStat.completed / todayStat.total) * 100 : 0}%` }}
                        />
                      </div>
                    </>
                  )}
                </div>
                <Link href="/review" className="pressable flex flex-col items-center gap-1.5" aria-label="Year in review" data-testid="link-year-review">
                  <GradeRing percentage={overall?.percentage ?? 0} empty={!hasYearData} size={84} onDark />
                  <span className="text-[11px] font-medium text-white/75">{now.getFullYear()} grade ›</span>
                </Link>
              </div>
            </section>

            <WeeklyRecapCard />
            <FocusBanner />
            <FocusAreaCard />
        <TimerBanner />
            <CoachCard />
            <AiLetterCard />
            <BackupReminder />

            <WeekStrip daily={byType.daily} curve={curve} skipped={skippedByType.daily} today={day} />
            <div className="mt-1.5 flex items-center justify-between px-1">
              {hasAreas && daily.length > 0 && (
              <div className="flex gap-1" role="radiogroup" aria-label="Group habits by">
                {(["time", "area"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={groupMode === m}
                    onClick={() => setGroupMode(m)}
                    className={cn("pressable rounded-full px-2.5 py-1 text-[12px] font-medium", groupMode === m ? "bg-primary/15 text-primary" : "text-muted-foreground")}
                    data-testid={`group-${m}`}
                  >
                    {m === "time" ? "By time" : "By area"}
                  </button>
                ))}
              </div>
            )}
              <span className="ml-auto">
                <ShareWeekButton />
              </span>
            </div>

            {/* Today's daily habits */}
            <ChecklistSection
              title="Today"
              period={day}
              habits={daily}
              skipped={todaySkipped}
              onToggle={(h) => tap(h, day.key)}
              emptyText="No daily habits yet. Tap + to add one."
              celebration
              sectionId="today"
              groupMode={groupMode}
              extra={
                daily.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleSkip("daily", day.key)}
                    className="pressable inline-flex items-center gap-1 text-[13px] font-medium text-primary"
                    data-testid="button-skip-today"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    {todaySkipped ? "Count today" : "Skip day"}
                  </button>
                )
              }
            />

            <DayNote date={day.key} className="mt-3" />

            <ChecklistSection
              title="This week"
              subtitle={`${week.label} · ${daysLeft(week, now)} ${daysLeft(week, now) === 1 ? "day" : "days"} left`}
              period={week}
              habits={byType.weekly.filter((h) => isDue(h, week.key))}
              groupMode={groupMode}
              skipped={skippedByType.weekly.has(week.key)}
              onToggle={(h) => tap(h, week.key)}
              sectionId="week"
            />

            <ChecklistSection
              title="This month"
              subtitle={`${month.label} · ${daysLeft(month, now)} ${daysLeft(month, now) === 1 ? "day" : "days"} left`}
              period={month}
              habits={byType.monthly.filter((h) => isDue(h, month.key))}
              groupMode={groupMode}
              skipped={skippedByType.monthly.has(month.key)}
              onToggle={(h) => tap(h, month.key)}
              sectionId="month"
              defaultCollapsed
            />

            <ChecklistSection
              title="This quarter"
              subtitle={`${quarter.label} · ${daysLeft(quarter, now)} days left`}
              period={quarter}
              habits={byType.quarterly.filter((h) => isDue(h, quarter.key))}
              skipped={skippedByType.quarterly.has(quarter.key)}
              onToggle={(h) => tap(h, quarter.key)}
              sectionId="quarter"
              defaultCollapsed
              groupMode={groupMode}
            />

            {habits.length > 0 && (
              <p className="mt-4 text-center text-[12px] text-muted-foreground" data-testid="text-edit-tip">
                Tip: swipe a habit left for Not today, Edit or Delete (and Didn't come up for situational habits), or right for its stats.
              </p>
            )}

            <IdeasCard />
          </>
        )}
      </PageBody>
    </>
  );
}

/** The last 7 days, each with its daily grade. Tap a day to open it. */
function WeekStrip({
  daily,
  curve,
  skipped,
  today,
}: {
  daily: HabitWithCompletions[];
  curve: { enabled: boolean; value: number };
  skipped: Set<string>;
  today: Period;
}) {
  const [, navigate] = useLocation();
  const days = Array.from({ length: 7 }, (_, i) => shiftPeriod(today, i - 6));
  if (daily.length === 0) return null;

  return (
    <section className="mt-4 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border/50" aria-label="Last 7 days">
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const active = daily.filter((h) => isActiveIn(h, d.key));
          const stat = periodStat(active, d.key, curve);
          const isToday = d.key === today.key;
          const isSkipped = skipped.has(d.key);
          const none = active.length === 0;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                focusPeriod("daily", d.key);
                navigate("/daily");
              }}
              className={cn("pressable flex flex-col items-center gap-1.5 rounded-xl py-1.5", isToday && "bg-primary/10")}
              data-testid={`strip-day-${d.key}`}
            >
              <span className={cn("text-[11px] font-medium", isToday ? "text-primary" : "text-muted-foreground")}>
                {isToday ? "Today" : d.sub}
              </span>
              <MiniDot pct={stat.pct} none={none} skipped={isSkipped} pending={isToday && stat.completed < stat.total} />
              <span className="tabular text-[11px] text-muted-foreground">{d.short}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function MiniDot({ pct, none, skipped, pending }: { pct: number; none: boolean; skipped: boolean; pending: boolean }) {
  if (none) return <span className="h-8 w-8 rounded-full border-2 border-dashed border-muted-foreground/20" />;
  if (skipped)
    return (
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <SkipForward className="h-3.5 w-3.5" />
      </span>
    );
  const color = gradeHex(pct);
  return (
    <span
      className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold"
      style={
        pending && pct === 0
          ? { border: "2px solid hsl(var(--muted-foreground) / .3)", color: "hsl(var(--muted-foreground))" }
          : { backgroundColor: `${color}22`, color }
      }
    >
      {pending && pct === 0 ? "·" : calculateGrade(pct)}
    </span>
  );
}

export type GroupMode = "time" | "area";
const GROUP_KEY = "inhabituate-group-by";

type Group = { id: string; label: string; emoji: string; area?: Category | null; habits: HabitWithCompletions[] };

function ChecklistSection({
  title,
  subtitle,
  period,
  habits,
  skipped,
  onToggle,
  emptyText,
  celebration = false,
  extra,
  sectionId,
  defaultCollapsed = false,
  groupMode = "time",
}: {
  sectionId: string;
  defaultCollapsed?: boolean;
  title: string;
  subtitle?: string;
  period: Period;
  habits: HabitWithCompletions[];
  skipped: boolean;
  onToggle: (h: HabitWithCompletions) => void;
  emptyText?: string;
  celebration?: boolean;
  extra?: React.ReactNode;
  groupMode?: GroupMode;
}) {
  const [showDone, setShowDone] = useState(false);
  const [showGiven, setShowGiven] = useState(false);
  const storeKey = `inhabituate-collapsed-${sectionId}`;
  const [collapsed, setCollapsed] = useState(() => {
    const v = localStorage.getItem(storeKey);
    return v === null ? defaultCollapsed : v === "1";
  });
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem(storeKey, c ? "0" : "1");
      return !c;
    });
  };

  const { missed, focus, focusArea } = useCoach();
  const { markMissed, markNoChance, categories, habits: allHabits, skippedByType, curve } = useHabits();
  const key = period.key;
  const settled = (h: HabitWithCompletions) => isMissedOn(h, key) || isNoChance(h, key);
  // Routine order: time of day, then your order, with stacked habits after their anchor.
  const given = routineOrder(habits.filter((h) => !isDone(h, key) && settled(h)), habits);
  const todo = routineOrder(habits.filter((h) => !isDone(h, key) && !settled(h)), habits);
  const coreTodo = todo.filter((h) => !h.bonus);
  const bonusTodo = todo.filter((h) => h.bonus);
  const coreMissed = given.filter((h) => !h.bonus && isMissedOn(h, key)).length;
  const done = routineOrder(habits.filter((h) => isDone(h, key)), habits);
  const bonusDoneCount = done.filter((h) => h.bonus).length;
  const nowPart = currentTimeOfDay();
  const byId = new Map(habits.map((h) => [h.id, h]));
  const year = new Date().getFullYear();

  const areaGrade = useMemo(() => {
    const m = new Map<string, Stat>();
    if (groupMode !== "area") return m;
    for (const c of categories) {
      const list = allHabits.filter((h) => h.categoryId === c.id);
      if (list.length) m.set(c.id, areaYearStat(list, year, skippedByType, curve));
    }
    return m;
  }, [groupMode, categories, allHabits, skippedByType, curve, year]);

  let groups: Group[] | null =
    groupMode === "area" && categories.length
      ? groupByArea(coreTodo, categories).map((g) => ({ id: g.id, label: g.label, emoji: g.emoji, area: g.category, habits: g.habits }))
      : period.type === "daily"
        ? groupByTime(coreTodo, habits)
        : null;
  if (bonusTodo.length) {
    groups = [
      ...(groups ?? (coreTodo.length ? [{ id: "all", label: "", emoji: "", habits: coreTodo }] : [])),
      { id: "bonus", label: "Bonus", emoji: "⭐", habits: bonusTodo },
    ];
  }

  // Confetti when the last core habit of the day gets checked off.
  const prevLeft = useRef(coreTodo.length);
  useEffect(() => {
    if (celebration && prevLeft.current > 0 && coreTodo.length === 0 && coreMissed === 0 && habits.some((h) => !h.bonus) && !skipped) confetti();
    prevLeft.current = coreTodo.length;
  }, [coreTodo.length, coreMissed, celebration, habits, skipped]);
  if (habits.length === 0 && !emptyText) return null;
  const hasCore = habits.some((h) => !h.bonus);
  const periodName = period.type === "daily" ? "today" : `this ${unitName(period.type, 1)}`;

  return (
    <section>
      <SectionTitle right={extra ?? subtitle}>
        <button type="button" onClick={toggleCollapsed} className="pressable -ml-1 inline-flex items-center gap-1" aria-expanded={!collapsed} data-testid={`section-toggle-${sectionId}`}>
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", collapsed && "-rotate-90")} />
          {title}
          {coreTodo.length > 0 && <span className="ml-1 text-[13px] font-medium text-muted-foreground">{coreTodo.length} left</span>}
          {coreTodo.length === 0 && hasCore && <span className="ml-1 text-[13px] font-medium text-primary">All done</span>}
          {bonusDoneCount > 0 && <span className="ml-1 text-[13px] font-medium text-amber-600">+{bonusDoneCount} bonus</span>}
        </button>
      </SectionTitle>
      {extra && subtitle && <p className="-mt-1 mb-2 px-1 text-xs text-muted-foreground">{subtitle}</p>}
      {collapsed ? null : (<>

      {habits.length === 0 ? (
        <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted-foreground ring-1 ring-border/50">{emptyText}</p>
      ) : (
        <>
          {hasCore && coreTodo.length === 0 && (
            given.some((h) => !h.bonus) ? (
              <p className="mb-3 rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground ring-1 ring-border/50" data-testid={`text-nothing-left-${sectionId}`}>
                Nothing left for {title.toLowerCase()}. {done.filter((h) => !h.bonus).length > 0 ? `${done.filter((h) => !h.bonus).length} done, ` : ""}
                {given.filter((h) => !h.bonus).length} not happening.
              </p>
            ) : celebration ? (
              <div className="animate-rise-in mb-3 flex items-center gap-3 rounded-2xl bg-primary/10 p-4 ring-1 ring-primary/20" data-testid="text-all-done">
                <PartyPopper className="h-7 w-7 shrink-0 text-primary" />
                <div>
                  <p className="font-semibold">Congratulations!</p>
                  <p className="text-sm text-muted-foreground">
                    You've completed all of your {bonusTodo.length ? "core " : ""}habits today.{bonusTodo.length ? " Bonus round?" : ""}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mb-3 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary ring-1 ring-primary/20">
                All done for {title.toLowerCase()} 🎉
              </p>
            )
          )}
          {todo.length > 0 && (
            <div className="space-y-3">
              {(groups ?? [{ id: "all", label: "", emoji: "", habits: todo } as Group]).map((g) => {
                const grade = g.area ? areaGrade.get(g.area.id) : undefined;
                return (
                  <div key={g.id} data-testid={g.label ? (g.area !== undefined ? `area-${g.id}` : `routine-${g.id}`) : undefined}>
                    {g.label && (
                      <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <span>{g.emoji}</span> <span className="truncate">{g.label}</span>
                        {g.id === nowPart && <span className="rounded-full bg-primary/15 px-1.5 py-px text-[10px] text-primary">Now</span>}
                        {focusArea && g.area?.id === focusArea.id && (
                          <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-px text-[10px] text-amber-700 dark:text-amber-400" data-testid="badge-focus-area">
                            Focus
                          </span>
                        )}
                        {g.id === "bonus" && <span className="font-medium normal-case tracking-normal">· never lowers your grade</span>}
                        {grade && grade.total > 0 && (
                          <span className="ml-auto shrink-0 rounded-full px-1.5 py-px text-[11px] font-bold normal-case tracking-normal" style={{ color: gradeHex(grade.pct), backgroundColor: `${gradeHex(grade.pct)}1f` }}>
                            {calculateGrade(grade.pct)}
                          </span>
                        )}
                      </p>
                    )}
                    <RowGroup className={cn(skipped && "opacity-60")}>
                      {g.habits.map((h) => (
                        <HabitRow
                          key={h.id}
                          habit={h}
                          checked={false}
                          meta={
                            focus?.id === h.id ? (
                              <span className="font-medium text-amber-600">⭐ This week's focus</span>
                            ) : missed.has(h.id) && period.type === "daily" ? (
                              <span className="font-medium text-orange-600" data-testid={`missed-${h.id}`}>
                                Missed last time · don't miss twice
                              </span>
                            ) : h.after && byId.get(h.after) ? (
                              <span data-testid={`after-${h.id}`}>
                                ↳ After {byId.get(h.after)!.emoji} {byId.get(h.after)!.title}
                              </span>
                            ) : (
                              habitHint(h)
                            )
                          }
                          leaveOnCheck={wouldComplete(h, key)}
                          progress={progressIn(h, key)}
                          onToggle={() => onToggle(h)}
                          onMiss={() => markMissed(h, key)}
                          onNoChance={h.situational ? () => markNoChance(h, key) : undefined}
                        />
                      ))}
                    </RowGroup>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {done.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowDone((s) => !s)}
            className="pressable flex w-full items-center gap-1 px-1 py-1.5 text-[13px] font-medium text-muted-foreground"
            aria-expanded={showDone}
            data-testid={`toggle-done-${sectionId}`}
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", showDone ? "" : "-rotate-90")} />
            Done · {done.length}
          </button>
          {showDone && (
            <RowGroup className="animate-rise-in">
              {done.map((h) => (
                <HabitRow key={h.id} habit={h} checked meta={doneHint(h, key)} progress={progressIn(h, key)} onToggle={() => onToggle(h)} />
              ))}
            </RowGroup>
          )}
        </div>
      )}
      {given.length > 0 && (
        <div className="mt-1">
          <button
            type="button"
            onClick={() => setShowGiven((v) => !v)}
            className="pressable flex w-full items-center gap-1 px-1 py-1.5 text-[13px] font-medium text-muted-foreground"
            aria-expanded={showGiven}
            data-testid={`toggle-not-today-${sectionId}`}
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", showGiven ? "" : "-rotate-90")} />
            Not {periodName} · {given.length}
          </button>
          {showGiven && (
            <RowGroup className="animate-rise-in">
              {given.map((h) => {
                const nc = isNoChance(h, key);
                return (
                  <div key={h.id} className="flex items-center gap-3 px-3.5 py-2.5" data-testid={`not-today-${h.id}`}>
                    <span className="opacity-50">
                      <HabitIcon habit={h} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[15px] font-semibold text-muted-foreground", !nc && "line-through decoration-muted-foreground/40")}>{h.title}</span>
                      <span className={cn("block text-xs", nc ? "text-sky-600" : "text-orange-600")}>{nc ? "Didn't come up · doesn't count" : "Counted as missed"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => (nc ? markNoChance(h, key, false) : markMissed(h, key, false))}
                      className="pressable rounded-full bg-muted px-3 py-1.5 text-[13px] font-medium"
                      data-testid={`button-restore-${h.id}`}
                    >
                      Undo
                    </button>
                  </div>
                );
              })}
            </RowGroup>
          )}
        </div>
      )}
      </>)}
    </section>
  );
}

/** Small hints under a habit: its question, Day One, situational. */
function habitHint(h: HabitWithCompletions) {
  const bits: string[] = [];
  if (h.prompt) bits.push(`✍️ ${h.prompt === h.title ? "Write it down" : h.prompt}`);
  if (h.dayOne) bits.push("📓 Day One");
  if (h.situational) bits.push("When it comes up");
  return bits.length ? <span className="truncate">{bits.join(" · ")}</span> : undefined;
}

/** What you wrote, shown under a done write-in habit. */
function doneHint(h: HabitWithCompletions, key: string) {
  const text = h.completions.find((c) => c.date === key)?.text;
  return text ? <span className="line-clamp-1 italic">“{text}”</span> : undefined;
}

const TYPE_SHORT: Record<HabitType, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" };

/** A handful of popular habits you don't have yet, added with one tap. */
function IdeasCard() {
  const { habits, categories, createHabit } = useHabits();
  const [order, setOrder] = useState(() => shuffle(HABIT_SUGGESTIONS));
  const ideas = useMemo(() => unusedSuggestions(order, habits).slice(0, 6), [order, habits]);
  if (ideas.length === 0) return null;

  return (
    <section className="mt-7" data-testid="card-ideas">
      <div className="mb-2 flex items-end justify-between px-1">
        <div>
          <h2 className="inline-flex items-center gap-1.5 text-[17px] font-semibold">
            <Sparkles className="h-4 w-4 text-primary" /> Quick add
          </h2>
          <p className="text-[13px] text-muted-foreground">Popular habits you could try</p>
        </div>
        <button
          type="button"
          onClick={() => setOrder(shuffle(HABIT_SUGGESTIONS))}
          className="pressable inline-flex items-center gap-1 text-[13px] font-medium text-primary"
          data-testid="button-shuffle-ideas"
        >
          <Shuffle className="h-3.5 w-3.5" /> Shuffle
        </button>
      </div>
      <div className="overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/60">
        {ideas.map((idea, i) => (
          <button
            key={idea.title}
            type="button"
            disabled={createHabit.isPending}
            onClick={() =>
              createHabit.mutate({
                title: idea.title,
                emoji: idea.emoji,
                type: idea.type,
                categoryId: categoryIdFor(idea, categories),
              })
            }
            className={cn(
              "pressable flex w-full items-center gap-3 px-4 py-3 text-left",
              i > 0 && "border-t border-border/60",
            )}
            data-testid={`button-template-${i}`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-lg">{idea.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{idea.title}</span>
              <span className="block text-[12px] text-muted-foreground">{TYPE_SHORT[idea.type]}</span>
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Plus className="h-4 w-4" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

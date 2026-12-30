import { useEffect, useMemo, useRef, useState } from "react";
import { TodayBrief } from "@/components/today-brief";
import { useShareWeek } from "@/components/share-week";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RatingChip } from "@/components/rating-bar";
import { askRating } from "@/lib/rating";
import { AiLetterCard } from "@/components/ai-coach";
import { TimerBanner } from "@/components/amount-sheet";
import { useCoach } from "@/lib/useCoach";
import { currentTimeOfDay, groupByTime, routineOrder } from "@/lib/routines";
import { confetti } from "@/lib/confetti";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { ChevronDown, MoreHorizontal, PartyPopper, Plus, Share2, Shuffle, SkipForward, Sparkles } from "lucide-react";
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
  ratingOn,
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
              <WeekStrip daily={byType.daily} curve={curve} skipped={skippedByType.daily} today={day} />
            </section>

            <TimerBanner />
            <TodayBrief />
            <AiLetterCard />
            <BackupReminder />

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
                  <TodayMenu
                    skipped={todaySkipped}
                    onSkip={() => toggleSkip("daily", day.key)}
                    groupMode={groupMode}
                    onGroupMode={hasAreas ? setGroupMode : undefined}
                  />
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
              defaultCollapsed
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
                Swipe left: skip or hide · right: stats · hold to edit
              </p>
            )}

            {habits.length <= 10 && <IdeasCard />}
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
    <div className="relative mt-4 grid grid-cols-7 gap-1 border-t border-white/15 pt-3" aria-label="Last 7 days">
      {days.map((d) => {
        const active = daily.filter((h) => isActiveIn(h, d.key));
        const stat = periodStat(active, d.key, curve);
        const isToday = d.key === today.key;
        const isSkipped = skipped.has(d.key);
        const none = active.length === 0;
        const pending = isToday && stat.completed < stat.total;
        return (
          <button
            key={d.key}
            type="button"
            onClick={() => {
              focusPeriod("daily", d.key);
              navigate("/daily");
            }}
            className="pressable flex flex-col items-center gap-1"
            aria-label={`${d.label}: ${none ? "no habits" : isSkipped ? "skipped" : calculateGrade(stat.pct)}`}
            data-testid={`strip-day-${d.key}`}
          >
            <span className={cn("text-[10px] font-semibold uppercase", isToday ? "text-white" : "text-white/60")}>{isToday ? "Today" : d.sub.slice(0, 3)}</span>
            <MiniDot pct={stat.pct} none={none} skipped={isSkipped} pending={pending} />
          </button>
        );
      })}
    </div>
  );
}

function MiniDot({ pct, none, skipped, pending }: { pct: number; none: boolean; skipped: boolean; pending: boolean }) {
  if (none) return <span className="h-7 w-7 rounded-full border-2 border-dashed border-white/25" />;
  if (skipped)
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white/80">
        <SkipForward className="h-3 w-3" />
      </span>
    );
  if (pending && pct === 0) return <span className="h-7 w-7 rounded-full border-2 border-white/40" />;
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[11px] font-bold" style={{ color: gradeHex(pct) }}>
      {calculateGrade(pct)}
    </span>
  );
}

/** The "···" menu on Today's heading: skip the day, group by time or area, share the week. */
function TodayMenu({
  skipped,
  onSkip,
  groupMode,
  onGroupMode,
}: {
  skipped: boolean;
  onSkip: () => void;
  groupMode: GroupMode;
  onGroupMode?: (m: GroupMode) => void;
}) {
  const share = useShareWeek();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="pressable -mr-1.5 rounded-full p-1.5 text-muted-foreground" aria-label="Today options" data-testid="button-today-menu">
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        {onGroupMode && (
          <>
            <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Group habits</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={groupMode} onValueChange={(v) => onGroupMode(v as GroupMode)}>
              <DropdownMenuRadioItem value="time" data-testid="group-time">By time of day</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="area" data-testid="group-area">By area</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => share.share()} disabled={share.busy} data-testid="button-share-week">
          <Share2 className="mr-2 h-4 w-4" /> Share my week
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSkip} data-testid="button-skip-today">
          <SkipForward className="mr-2 h-4 w-4" /> {skipped ? "Count today again" : "Skip today"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
  const [showBonus, setShowBonus] = useState(() => localStorage.getItem("inhabituate-show-bonus") === "1");
  const toggleBonus = () => {
    localStorage.setItem("inhabituate-show-bonus", showBonus ? "0" : "1");
    setShowBonus(!showBonus);
  };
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

  const { missed, focusArea } = useCoach();
  const { markMissed, markNoChance, categories, habits: allHabits, skippedByType, curve, profile } = useHabits();
  const key = period.key;
  const committed = new Set((profile?.coach?.commitments ?? []).filter((c) => c.key === key).map((c) => c.habitId));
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
                {given.filter((h) => !h.bonus).length} skipped or hidden.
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
                    {g.id === "bonus" ? (
                      <button
                        type="button"
                        onClick={toggleBonus}
                        aria-expanded={showBonus}
                        className="pressable mb-1.5 flex w-full items-center gap-1.5 px-1 text-left text-[12px] font-semibold uppercase tracking-wide text-muted-foreground"
                        data-testid="toggle-bonus"
                      >
                        <span>⭐</span> Bonus · {g.habits.length}
                        <span className="font-medium normal-case tracking-normal">· never lowers your grade</span>
                        <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", !showBonus && "-rotate-90")} />
                      </button>
                    ) : g.label && (
                      <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <span>{g.emoji}</span> <span className="truncate">{g.label}</span>
                        {g.id === nowPart && <span className="rounded-full bg-primary/15 px-1.5 py-px text-[10px] text-primary">Now</span>}
                        {focusArea && g.area?.id === focusArea.id && (
                          <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-px text-[10px] text-amber-700 dark:text-amber-400" data-testid="badge-focus-area">
                            Focus
                          </span>
                        )}
                        {grade && grade.total > 0 && (
                          <span className="ml-auto shrink-0 rounded-full px-1.5 py-px text-[11px] font-bold normal-case tracking-normal" style={{ color: gradeHex(grade.pct), backgroundColor: `${gradeHex(grade.pct)}1f` }}>
                            {calculateGrade(grade.pct)}
                          </span>
                        )}
                      </p>
                    )}
                    {(g.id !== "bonus" || showBonus) && (
                    <RowGroup className={cn(skipped && "opacity-60")}>
                      {g.habits.map((h) => (
                        <HabitRow
                          key={h.id}
                          habit={h}
                          checked={false}
                          showArea={false}
                          flag={
                            missed.has(h.id) && period.type === "daily" && !h.bonus ? (
                              <span
                                className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-orange-500 ring-2 ring-card"
                                title="Missed last time: don't miss twice"
                                aria-label="Missed last time"
                                data-testid={`missed-${h.id}`}
                              />
                            ) : undefined
                          }
                          meta={habitHint(h, key, byId.get(h.after ?? ""), committed.has(h.id))}
                          leaveOnCheck={wouldComplete(h, key)}
                          progress={progressIn(h, key)}
                          onToggle={() => onToggle(h)}
                          onMiss={() => markMissed(h, key)}
                          onNoChance={() => markNoChance(h, key)}
                        />
                      ))}
                    </RowGroup>
                    )}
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
                <HabitRow
                  key={h.id}
                  habit={h}
                  checked
                  showArea={false}
                  meta={doneHint(h, key)}
                  progress={progressIn(h, key)}
                  onToggle={() => onToggle(h)}
                  trailing={h.rate ? <RatingChip rating={ratingOn(h, key)} onClick={() => askRating(h.id, key)} testId={`rate-${h.id}`} /> : undefined}
                />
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
            Skipped & hidden · {given.length}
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
                      <span className={cn("block text-xs", nc ? "text-sky-600" : "text-orange-600")}>{nc ? "Skipped · doesn't count" : "Hidden · counted as missed"}</span>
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

/** Small hints under a habit: count so far, stacking, and icons for write-in, Day One, rating, situational. */
function habitHint(h: HabitWithCompletions, key: string, anchor?: HabitWithCompletions, committed = false) {
  const p = progressIn(h, key);
  const bits: string[] = [];
  if (committed) bits.push("🤝 Committed");
  if (h.amount && p.target > 1) bits.push(`${p.count} of ${p.target} ${h.amount.unit}`);
  else if (p.target > 1) bits.push(`${p.count} of ${p.target} days`);
  if (anchor) bits.push(`↳ after ${anchor.emoji}`);
  if (h.situational) bits.push("if it comes up");
  const icons = [h.prompt && "✍️", h.dayOne && "📓"].filter(Boolean).join(" ");
  if (icons) bits.push(icons);
  return bits.length ? (
    <span className="truncate" data-testid={anchor ? `after-${h.id}` : undefined}>
      {bits.join(" · ")}
    </span>
  ) : undefined;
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

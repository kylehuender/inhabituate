import { useMemo } from "react";
import { Link } from "wouter";
import { CalendarCheck2, CheckCheck, Flame, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { PageBody, PageHeader, SectionTitle, YearPill } from "@/components/app-shell";
import { areaYearStat } from "@/lib/areas";
import { showedUp } from "@/lib/periods";
import { cn } from "@/lib/utils";
import { GradeChip, GradeRing } from "@/components/grade-ring";
import { HabitIcon } from "@/components/habit-row";
import { useYear } from "@/components/year-provider";
import { useHabits } from "@/lib/useHabits";
import { useCoach } from "@/lib/useCoach";
import { YearHeatmap } from "@/components/heatmap";
import { applyCurve, calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { dateKey, dailyAverage, habitStreaks, habitYearStat, unitName, type Stat } from "@/lib/periods";
import type { HabitType, HabitWithCompletions } from "@shared/schema";

const TYPE_LABEL: Record<HabitType, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly" };

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** A year at a glance: overall grade, month by month, categories, best and worst habits. */
export default function ReviewPage() {
  const now = new Date();
  const { selectedYear: year } = useYear();
  const { habits, curve, skippedByType } = useHabits();
  const { achievements, days } = useCoach();
  const dayMap = useMemo(() => new Map(days.map((d) => [d.key, d])), [days]);
  const todayKey = dateKey(now);

  const data = useMemo(() => {
    const daily = habits.filter((h) => h.type === "daily");
    const overall = dailyAverage(daily, new Date(year, 0, 1), new Date(year, 11, 31), skippedByType.daily, now);
    const months = Array.from({ length: 12 }, (_, m) => dailyAverage(daily, new Date(year, m, 1), new Date(year, m + 1, 0), skippedByType.daily, now));

    const stats = new Map<string, Stat>();
    for (const h of habits) stats.set(h.id, habitYearStat(h, year, skippedByType[h.type], curve, now));
    const graded = habits.filter((h) => stats.get(h.id)!.total > 0);

    const byType = (["daily", "weekly", "monthly", "quarterly"] as HabitType[])
      .map((t) => {
        const list = graded.filter((h) => h.type === t);
        return { type: t, count: list.length, pct: avg(list.map((h) => stats.get(h.id)!.pct)) };
      })
      .filter((t) => t.type !== "quarterly" || t.count > 0);

    // Each area's grade: every graded period of its core habits, pooled.
    const catMap = new Map<string, { name: string; color: string; emoji: string; list: HabitWithCompletions[] }>();
    for (const h of graded) {
      const key = h.category?.id ?? "none";
      const entry = catMap.get(key) ?? { name: h.category?.name ?? "No area", color: h.category?.color ?? "#8A9690", emoji: h.category?.emoji ?? "", list: [] };
      entry.list.push(h);
      catMap.set(key, entry);
    }
    const categories = Array.from(catMap.values())
      .map((c) => {
        // Average "showed up" rating across the area's rated habits this year.
        let sum = 0;
        let n = 0;
        for (const h of c.list) {
          const su = showedUp(h, `${year}`, `${year}~`);
          sum += su.avg * su.count;
          n += su.count;
        }
        return { ...c, pct: areaYearStat(c.list, year, skippedByType, curve, now).pct, showedUp: n ? Math.round((sum / n) * 10) / 10 : 0 };
      })
      .sort((a, b) => b.pct - a.pct);

    // Rank habits with at least a few graded periods so one lucky day doesn't top the list.
    const ranked = graded
      .filter((h) => stats.get(h.id)!.total >= (h.type === "daily" ? 5 : 2))
      .sort((a, b) => stats.get(b.id)!.pct - stats.get(a.id)!.pct || stats.get(b.id)!.total - stats.get(a.id)!.total);
    const best = ranked.slice(0, 3).filter((h) => stats.get(h.id)!.pct >= 70);
    // The weakest few, never repeating one already listed as going great.
    const worst = ranked
      .slice(best.length)
      .filter((h) => stats.get(h.id)!.pct < 90)
      .slice(-3)
      .reverse();

    let longest: { habit: HabitWithCompletions; best: number } | null = null;
    for (const h of graded) {
      const s = habitStreaks(h, skippedByType[h.type], now);
      if (!longest || s.best > longest.best) longest = { habit: h, best: s.best };
    }

    const checkOffs = habits.reduce((n, h) => n + h.completions.filter((c) => c.completed && c.date.startsWith(String(year))).length, 0);
    return { overall, months, stats, byType, categories, best, worst, longest, checkOffs, graded };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits, year, skippedByType, curve]);

  const overallPct = applyCurve(data.overall.pct, curve.enabled, curve.value);
  const nothingYet = data.graded.length === 0 && data.overall.days === 0;
  const monthNames = Array.from({ length: 12 }, (_, m) => new Date(year, m, 1).toLocaleDateString(undefined, { month: "narrow" }));

  return (
    <>
      <PageHeader title="Year in review" back={{ href: "/settings", label: "Settings" }} right={<YearPill />} />
      <PageBody>
        {nothingYet ? (
          <p className="mt-6 rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground ring-1 ring-border/50">
            {year > now.getFullYear() ? `${year} hasn't started yet.` : `Nothing to review for ${year} yet. Check off a few habits and come back.`}
          </p>
        ) : (
          <>
            <section
              className="animate-rise-in relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-primary/20"
              style={{ background: "var(--hero-bg)" }}
              data-testid="card-review-overall"
            >
              <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-4">
                <GradeRing percentage={overallPct} size={96} empty={data.overall.days === 0} onDark />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-white/75">{year} overall</p>
                  <p className="text-3xl font-bold" data-testid="text-review-grade">
                    {data.overall.days ? calculateGrade(overallPct) : "–"}
                  </p>
                  <p className="text-sm text-white/85">from your daily habits</p>
                </div>
              </div>
            </section>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <Tile icon={<CheckCheck className="h-4 w-4 text-primary" />} value={data.checkOffs.toLocaleString()} label="check-offs" />
              <Tile icon={<CalendarCheck2 className="h-4 w-4 text-primary" />} value={String(data.overall.perfectDays)} label="perfect days" />
              <Tile
                icon={<Flame className="h-4 w-4 text-orange-500" />}
                value={data.longest ? `${data.longest.best}` : "0"}
                label={data.longest ? `${unitName(data.longest.habit.type, data.longest.best)} best streak` : "best streak"}
              />
            </div>
            {data.longest && data.longest.best > 1 && (
              <p className="mt-1.5 px-1 text-xs text-muted-foreground">
                Best streak: {data.longest.habit.emoji} {data.longest.habit.title}
              </p>
            )}

            <SectionTitle>Every day</SectionTitle>
            <YearHeatmap
              year={year}
              testId="heatmap-year"
              valueFor={(k) => {
                if (k > todayKey) return "future";
                const d = dayMap.get(k);
                if (!d || d.due === 0) return "off";
                if (d.skipped) return "skipped";
                return d.done / d.due;
              }}
            />

            <SectionTitle>Month by month</SectionTitle>
            <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="review-months">
              <div className="flex h-32 items-end justify-between gap-1.5">
                {data.months.map((m, i) => {
                  const pct = applyCurve(m.pct, curve.enabled, curve.value);
                  return (
                    <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                      <span className="tabular text-[9px] font-semibold text-muted-foreground">{m.days ? calculateGrade(pct) : ""}</span>
                      <div className="flex w-full flex-1 items-end overflow-hidden rounded-md bg-muted">
                        <div className="w-full rounded-md transition-[height] duration-500" style={{ height: m.days ? `${Math.max(4, pct)}%` : 0, backgroundColor: gradeHex(pct) }} />
                      </div>
                      <span className="text-[10px] font-medium text-muted-foreground">{monthNames[i]}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <SectionTitle>By frequency</SectionTitle>
            <div className={cn("grid gap-2.5", data.byType.length > 3 ? "grid-cols-4" : "grid-cols-3")}>
              {data.byType.map((t) => (
                <div key={t.type} className="flex flex-col items-center gap-1.5 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border/50">
                  <GradeRing percentage={t.pct} size={56} empty={t.count === 0} />
                  <span className="text-xs font-medium text-muted-foreground">{TYPE_LABEL[t.type]}</span>
                </div>
              ))}
            </div>

            {data.categories.length > 0 && (
              <>
                <SectionTitle>By area</SectionTitle>
                <section className="space-y-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="review-categories">
                  {data.categories.map((c) => (
                    <div key={c.name}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 font-medium">
                          {c.emoji ? <span>{c.emoji}</span> : <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />}
                          {c.name}
                        </span>
                        {c.showedUp > 0 && (
                          <span className="ml-auto mr-2 text-xs text-muted-foreground" data-testid="text-area-showed-up">
                            showed up {c.showedUp}/7
                          </span>
                        )}
                        <span className="tabular font-semibold" style={{ color: gradeHex(c.pct) }}>
                          {calculateGrade(c.pct)} · {c.pct}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${c.pct}%`, backgroundColor: c.color }} />
                      </div>
                    </div>
                  ))}
                </section>
              </>
            )}

            {data.best.length > 0 && (
              <>
                <SectionTitle>
                  <span className="inline-flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-primary" /> Going great
                  </span>
                </SectionTitle>
                <HabitList habits={data.best} stats={data.stats} />
              </>
            )}
            {data.worst.length > 0 && (
              <>
                <SectionTitle>
                  <span className="inline-flex items-center gap-1.5">
                    <TrendingDown className="h-4 w-4 text-orange-500" /> Needs some love
                  </span>
                </SectionTitle>
                <HabitList habits={data.worst} stats={data.stats} />
              </>
            )}

            <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" /> Grades only count days, weeks and months that have finished (or that you completed).
            </p>
          </>
        )}

        {achievements.length > 0 && <Achievements list={achievements} />}
      </PageBody>
    </>
  );
}

function Achievements({ list }: { list: { id: string; emoji: string; title: string; desc: string; earned: boolean; progress?: string }[] }) {
  const earned = list.filter((a) => a.earned).length;
  return (
    <>
      <SectionTitle>
        Achievements · {earned} of {list.length}
      </SectionTitle>
      <div className="grid grid-cols-3 gap-2" data-testid="achievements">
        {list.map((a) => (
          <div
            key={a.id}
            className={`rounded-2xl p-2.5 text-center ring-1 ${a.earned ? "bg-card shadow-sm ring-border/50" : "bg-muted/40 ring-transparent"}`}
            data-testid={`achievement-${a.id}`}
            data-earned={a.earned ? "yes" : "no"}
          >
            <div className={`text-2xl ${a.earned ? "" : "opacity-30 grayscale"}`}>{a.emoji}</div>
            <p className={`mt-1 text-[12px] font-semibold leading-tight ${a.earned ? "" : "text-muted-foreground"}`}>{a.title}</p>
            <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{a.earned ? a.desc : a.progress ?? a.desc}</p>
          </div>
        ))}
      </div>
    </>
  );
}

function Tile({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border/50">
      {icon}
      <p className="tabular mt-1.5 text-xl font-bold leading-none">{value}</p>
      <p className="mt-1 text-[11px] leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}

function HabitList({ habits, stats }: { habits: HabitWithCompletions[]; stats: Map<string, Stat> }) {
  return (
    <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50">
      {habits.map((h) => {
        const s = stats.get(h.id)!;
        return (
          <Link key={h.id} href={`/habits/${h.id}`} className="pressable flex items-center gap-3 px-3.5 py-2.5">
            <HabitIcon habit={h} size={38} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{h.title}</span>
              <span className="block text-xs text-muted-foreground">
                {s.completed} of {s.total} {unitName(h.type, s.total)}
              </span>
            </span>
            <GradeChip percentage={s.pct} />
          </Link>
        );
      })}
    </div>
  );
}

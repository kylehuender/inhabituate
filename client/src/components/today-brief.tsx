import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import { saveCoach, useCoach } from "@/lib/useCoach";
import { useHabits } from "@/lib/useHabits";
import { areaYearStat, focusSetting, nextFocusArea } from "@/lib/areas";
import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { isDone, isDue, isNoChance, periodFor } from "@/lib/periods";
import { cn } from "@/lib/utils";

/**
 * One card under the grade: last week's recap (until you've read it), this
 * week's focus area, and the coach's tip — each a single line that opens up.
 */
export function TodayBrief() {
  const { recap, state, tips, focusArea } = useCoach();
  const { habits, categories, profile, skippedByType, curve } = useHabits();
  const [open, setOpen] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);
  const now = new Date();
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const showRecap = !!recap && state.recapSeen !== recap.week.key;
  const tip = tips[Math.min(tipIndex, tips.length - 1)];

  // Focus area progress: everything in it that's due right now.
  let area: { done: number; due: number; grade: ReturnType<typeof areaYearStat> } | null = null;
  if (focusArea) {
    const inArea = habits.filter((h) => h.categoryId === focusArea.id);
    const due = inArea.filter((h) => {
      const k = periodFor(h.type, now).key;
      return isDue(h, k) && !isNoChance(h, k);
    });
    area = {
      due: due.length,
      done: due.filter((h) => isDone(h, periodFor(h.type, now).key)).length,
      grade: areaYearStat(inArea, now.getFullYear(), skippedByType, curve, now),
    };
  }
  const next = focusArea && focusSetting(profile).mode === "rotate" ? nextFocusArea(profile, categories, habits, now) : null;

  if (!showRecap && !focusArea && !tip) return null;
  const delta = recap && recap.prevPct !== null ? recap.pct - recap.prevPct : null;

  return (
    <section className="animate-rise-in mt-3 divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50" data-testid="card-brief">
      {showRecap && recap && (
        <BriefRow
          id="recap"
          open={open === "recap"}
          onToggle={toggle}
          icon={<span className="text-[15px] font-bold" style={{ color: gradeHex(recap.pct) }}>{calculateGrade(recap.pct)}</span>}
          label="Last week"
          title={
            <>
              {recap.pct}%
              {delta !== null && (
                <span className={cn("ml-1.5 text-[13px] font-medium", delta === 0 ? "text-muted-foreground" : delta > 0 ? "text-emerald-600" : "text-orange-600")}>
                  {delta === 0 ? "no change" : `${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)} pts`}
                </span>
              )}
            </>
          }
          testId="card-recap"
        >
          <p className="text-xs text-muted-foreground">
            {recap.week.label} · {recap.week.sub}
          </p>
          {recap.perfectDays > 0 && <p>🌟 {recap.perfectDays} perfect {recap.perfectDays === 1 ? "day" : "days"}</p>}
          {recap.improved && (
            <p>
              📈 Biggest win: {recap.improved.habit.emoji} {recap.improved.habit.title} ({recap.improved.from}% → {recap.improved.to}%)
            </p>
          )}
          {recap.slipped && (
            <p>
              📉 Slipped: {recap.slipped.habit.emoji} {recap.slipped.habit.title} ({recap.slipped.from}% → {recap.slipped.to}%)
            </p>
          )}
          {!recap.slipped && !recap.improved && <p className="text-muted-foreground">Steady week. Keep doing what you're doing.</p>}
          <button
            type="button"
            onClick={() => saveCoach({ recapSeen: recap.week.key })}
            className="pressable mt-1 rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-primary-foreground"
            data-testid="button-recap-close"
          >
            Got it
          </button>
        </BriefRow>
      )}

      {focusArea && area && (
        <BriefRow
          id="focus"
          open={open === "focus"}
          onToggle={toggle}
          icon={focusArea.emoji ? <span className="text-lg">{focusArea.emoji}</span> : <Compass className="h-4 w-4 text-amber-600" />}
          iconClass="bg-amber-500/15"
          label="Focus this week"
          title={<span data-testid="text-focus-area">{focusArea.name}</span>}
          trailing={
            area.due > 0 ? (
              <span className="tabular text-[13px] font-semibold text-amber-700 dark:text-amber-400" data-testid="text-focus-area-progress">
                {area.done}/{area.due}
              </span>
            ) : undefined
          }
          testId="card-focus-area"
        >
          {focusArea.description && <p className="text-muted-foreground">{focusArea.description}</p>}
          <p className="text-xs text-muted-foreground">
            {area.grade.total > 0 && (
              <>
                {now.getFullYear()} grade for this area:{" "}
                <b style={{ color: gradeHex(area.grade.pct) }}>{calculateGrade(area.grade.pct)}</b>
                {" · "}
              </>
            )}
            {area.done} of {area.due} due now done
            {next && next.id !== focusArea.id ? ` · Next week: ${next.emoji ? next.emoji + " " : ""}${next.name}` : ""}
          </p>
          <Link href="/settings" className="text-[13px] font-medium text-primary" data-testid="link-focus-settings">
            Change focus
          </Link>
        </BriefRow>
      )}

      {tip && (
        <BriefRow
          id="coach"
          open={open === "coach"}
          onToggle={toggle}
          icon={<span className="text-lg">{tip.emoji}</span>}
          iconClass="bg-primary/10"
          label="Coach"
          title={<span data-testid="text-coach-title">{tip.title}</span>}
          testId="card-coach"
        >
          <p className="text-muted-foreground">{tip.body}</p>
          <div className="flex items-center justify-between">
            {tip.href ? (
              <Link href={tip.href} className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
                Open habit <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span />
            )}
            {tips.length > 1 && (
              <button
                type="button"
                onClick={() => setTipIndex((tipIndex + 1) % tips.length)}
                className="pressable inline-flex items-center gap-0.5 text-[13px] font-medium text-primary"
                data-testid="button-next-tip"
              >
                Next tip ({Math.min(tipIndex, tips.length - 1) + 1}/{tips.length}) <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </BriefRow>
      )}
    </section>
  );
}

function BriefRow({
  id,
  open,
  onToggle,
  icon,
  iconClass = "bg-muted",
  label,
  title,
  trailing,
  testId,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: (id: string) => void;
  icon: ReactNode;
  iconClass?: string;
  label: string;
  title: ReactNode;
  trailing?: ReactNode;
  testId: string;
  children: ReactNode;
}) {
  return (
    <div data-testid={testId}>
      <button type="button" onClick={() => onToggle(id)} aria-expanded={open} className="pressable flex w-full items-center gap-3 px-3.5 py-2.5 text-left" data-testid={`brief-${id}`}>
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", iconClass)}>{icon}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
          <span className="block truncate text-[15px] font-semibold">{title}</span>
        </span>
        {trailing}
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="animate-rise-in space-y-1.5 px-4 pb-3.5 pl-[62px] text-sm leading-snug">{children}</div>}
    </div>
  );
}

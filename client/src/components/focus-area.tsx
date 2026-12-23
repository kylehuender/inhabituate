import { Link } from "wouter";
import { Compass } from "lucide-react";
import { useHabits } from "@/lib/useHabits";
import { useCoach } from "@/lib/useCoach";
import { areaYearStat, focusSetting, nextFocusArea } from "@/lib/areas";
import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { isDone, isDue, isNoChance, periodFor } from "@/lib/periods";

/** This week's focus area: what it's about, how it's going, and what's next in the rotation. */
export function FocusAreaCard() {
  const { focusArea } = useCoach();
  const { habits, categories, profile, skippedByType, curve } = useHabits();
  if (!focusArea) return null;
  const now = new Date();
  const inArea = habits.filter((h) => h.categoryId === focusArea.id);
  // Everything in the area that's due right now (today, this week, month or quarter).
  const due = inArea.filter((h) => {
    const k = periodFor(h.type, now).key;
    return isDue(h, k) && !isNoChance(h, k);
  });
  const done = due.filter((h) => isDone(h, periodFor(h.type, now).key)).length;
  const grade = areaYearStat(inArea, now.getFullYear(), skippedByType, curve, now);
  const next = focusSetting(profile).mode === "rotate" ? nextFocusArea(profile, categories, habits, now) : null;

  return (
    <section className="animate-rise-in mt-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="card-focus-area">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-2xl">
          {focusArea.emoji || <Compass className="h-5 w-5 text-amber-600" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">This week's focus area</p>
          <p className="text-[17px] font-semibold leading-snug" data-testid="text-focus-area">
            {focusArea.name}
          </p>
          {focusArea.description && <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{focusArea.description}</p>}
        </div>
        {grade.total > 0 && (
          <span
            className="shrink-0 rounded-full px-2 py-0.5 text-sm font-bold"
            style={{ color: gradeHex(grade.pct), backgroundColor: `${gradeHex(grade.pct)}1f` }}
            title={`${now.getFullYear()} grade for this area`}
          >
            {calculateGrade(grade.pct)}
          </span>
        )}
      </div>
      {due.length > 0 && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-amber-500 transition-[width] duration-500" style={{ width: `${(done / due.length) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground" data-testid="text-focus-area-progress">
            {done} of {due.length} done right now{next && next.id !== focusArea.id ? ` · Next week: ${next.emoji ? next.emoji + " " : ""}${next.name}` : ""}
          </p>
        </div>
      )}
      <div className="mt-2 flex justify-end">
        <Link href="/settings" className="text-[13px] font-medium text-primary" data-testid="link-focus-settings">
          Change
        </Link>
      </div>
    </section>
  );
}

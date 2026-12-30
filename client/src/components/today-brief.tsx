import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import { commitTo, saveCoach, useCoach } from "@/lib/useCoach";
import { commitProposals, commitmentStatus, type Tip } from "@/lib/coach";
import { useHabits } from "@/lib/useHabits";
import { areaYearStat, focusSetting, nextFocusArea } from "@/lib/areas";
import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { isDone, isDue, isNoChance, periodFor } from "@/lib/periods";
import { cn } from "@/lib/utils";

/**
 * Under the grade: the coach (always open), then last week's recap (until
 * you've read it) and this week's focus area, each a line that opens up.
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

  const delta = recap && recap.prevPct !== null ? recap.pct - recap.prevPct : null;
  const rows = showRecap || (focusArea && area);

  return (
    <>
    <CoachCard tips={tips} tip={tip} tipIndex={tipIndex} onNextTip={() => setTipIndex((tipIndex + 1) % tips.length)} />
    {rows && (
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

    </section>
    )}
    </>
  );
}

/**
 * The coach, always open: a commitment to make (a habit you've missed a few
 * times in a row), the commitments you've made today, and one tip.
 */
function CoachCard({ tips, tip, tipIndex, onNextTip }: { tips: Tip[]; tip: Tip | undefined; tipIndex: number; onNextTip: () => void }) {
  const { habits, skippedByType, profile } = useHabits();
  const { state } = useCoach();
  const now = new Date();
  const proposal = commitProposals(habits, skippedByType, state, now)[0];
  const status = commitmentStatus(habits, state, now);
  if (!proposal && !status.open.length && !tip) return null;

  const when = (h: { type: string }) => (h.type === "daily" ? "today" : "this week");
  const unit = (h: { type: string }, n: number) => (h.type === "daily" ? (n === 1 ? "day" : "days") : n === 1 ? "week" : "weeks");
  const name = profile?.firstName;

  return (
    <section className="animate-rise-in mt-3 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50" data-testid="card-coach">
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">Coach</span>
        {status.total > 0 && (
          <span className="ml-auto text-[11px] font-medium text-muted-foreground" data-testid="text-commit-record">
            🤝 {status.kept} of {status.total} commitments kept
          </span>
        )}
      </div>

      {proposal && (
        <div className="mx-3 mt-2.5 rounded-xl bg-primary/8 p-3.5 ring-1 ring-primary/20" style={{ backgroundColor: "hsl(var(--primary) / 0.07)" }} data-testid="card-commit">
          <p className="text-[15px] font-semibold leading-snug">
            {proposal.habit.emoji} {proposal.habit.title}
          </p>
          <p className="mt-1 text-sm leading-snug text-muted-foreground">
            Missed {proposal.run} {unit(proposal.habit, proposal.run)} in a row. People who commit out loud are far more likely to follow through.
            {name ? ` Will you commit to it ${when(proposal.habit)}, ${name}?` : ` Will you commit to it ${when(proposal.habit)}?`}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => commitTo(proposal.habit.id, proposal.key)}
              className="pressable rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground"
              data-testid="button-commit"
            >
              🤝 I commit
            </button>
            <button
              type="button"
              onClick={() => saveCoach({ laterFor: { ...(state.laterFor ?? {}), [proposal.habit.id]: proposal.key } })}
              className="pressable rounded-full px-3 py-2 text-[13px] font-medium text-muted-foreground"
              data-testid="button-commit-later"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}

      {status.open.length > 0 && (
        <div className="mt-2.5 px-4" data-testid="list-commitments">
          <p className="text-[12px] font-medium text-muted-foreground">Your commitments</p>
          <ul className="mt-1 space-y-1">
            {status.open.map(({ habit, done }) => (
              <li key={habit.id} className="flex items-center gap-2 text-[14px]" data-testid={`commitment-${habit.id}`}>
                <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px]", done ? "bg-emerald-500 text-white" : "ring-2 ring-primary/40")}>{done ? "✓" : ""}</span>
                <span className={cn("min-w-0 flex-1 truncate", done && "text-muted-foreground line-through")}>
                  {habit.emoji} {habit.title}
                </span>
                <span className={cn("text-xs font-medium", done ? "text-emerald-600" : "text-primary")}>{done ? "Kept" : when(habit)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tip && (
        <div className={cn("flex gap-3 px-4 pb-3.5", proposal || status.open.length ? "mt-3 border-t border-border/60 pt-3" : "mt-1.5")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg">{tip.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-snug" data-testid="text-coach-title">{tip.title}</p>
            <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{tip.body}</p>
            <div className="mt-1.5 flex items-center justify-between">
              {tip.href ? (
                <Link href={tip.href} className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
                  Open habit <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span />
              )}
              {tips.length > 1 && (
                <button type="button" onClick={onNextTip} className="pressable inline-flex items-center gap-0.5 text-[13px] font-medium text-primary" data-testid="button-next-tip">
                  Next tip ({Math.min(tipIndex, tips.length - 1) + 1}/{tips.length}) <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {!tip && <div className="pb-3.5" />}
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

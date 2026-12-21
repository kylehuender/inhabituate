import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ChevronRight, Star, X } from "lucide-react";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { saveCoach, useCoach } from "@/lib/useCoach";
import { confetti } from "@/lib/confetti";
import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { cn } from "@/lib/utils";

/** Today's coaching tip, with a way to flip through the others. */
export function CoachCard() {
  const { tips } = useCoach();
  const [i, setI] = useState(0);
  const tip = tips[Math.min(i, tips.length - 1)];
  if (!tip) return null;
  return (
    <section className="animate-rise-in mt-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="card-coach">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl" aria-hidden>
          {tip.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Coach</p>
          <p className="text-[15px] font-semibold leading-snug" data-testid="text-coach-title">
            {tip.title}
          </p>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{tip.body}</p>
          {tip.href && (
            <Link href={tip.href} className="mt-1.5 inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
              Open habit <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
      {tips.length > 1 && (
        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-1">
            {tips.map((t, j) => (
              <span key={t.id} className={cn("h-1.5 rounded-full transition-all", j === i ? "w-4 bg-primary" : "w-1.5 bg-muted-foreground/25")} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setI((i + 1) % tips.length)}
            className="pressable inline-flex items-center gap-0.5 text-[13px] font-medium text-primary"
            data-testid="button-next-tip"
          >
            Next tip <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}

/** Monday's look back at last week, with an offer to pick a focus habit. */
export function WeeklyRecapCard() {
  const { recap, state, week } = useCoach();
  if (!recap || state.recapSeen === recap.week.key) return null;
  const close = (focusId?: string) =>
    saveCoach({ recapSeen: recap.week.key, ...(focusId ? { focus: { habitId: focusId, week } } : {}) });
  const delta = recap.prevPct === null ? null : recap.pct - recap.prevPct;

  return (
    <section className="animate-rise-in mt-4 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50" data-testid="card-recap">
      <div className="flex items-center justify-between bg-primary/10 px-4 py-2.5">
        <p className="text-[13px] font-semibold text-primary">
          Your week in review · {recap.week.label} ({recap.week.sub})
        </p>
        <button type="button" onClick={() => close()} className="pressable -mr-1 rounded-full p-1 text-muted-foreground" aria-label="Close recap" data-testid="button-recap-close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2.5 p-4">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold" style={{ color: gradeHex(recap.pct) }}>
            {calculateGrade(recap.pct)}
          </span>
          <span className="tabular text-sm font-semibold">{recap.pct}%</span>
          {delta !== null && (
            <span className={cn("tabular text-sm font-medium", delta >= 0 ? "text-emerald-600" : "text-orange-600")}>
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)} pts vs the week before
            </span>
          )}
        </div>
        {recap.perfectDays > 0 && <p className="text-sm">🌟 {recap.perfectDays} perfect {recap.perfectDays === 1 ? "day" : "days"}</p>}
        {recap.improved && (
          <p className="text-sm">
            📈 Biggest win: {recap.improved.habit.emoji} {recap.improved.habit.title} ({recap.improved.from}% → {recap.improved.to}%)
          </p>
        )}
        {recap.slipped && (
          <p className="text-sm">
            📉 Slipped: {recap.slipped.habit.emoji} {recap.slipped.habit.title} ({recap.slipped.from}% → {recap.slipped.to}%)
          </p>
        )}
        {recap.focus ? (
          <div className="mt-1 rounded-xl bg-muted/60 p-3">
            <p className="text-sm">
              Suggested focus for this week: <b>{recap.focus.emoji} {recap.focus.title}</b>
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" className="rounded-full" onClick={() => close(recap.focus!.id)} data-testid="button-set-focus">
                <Star className="mr-1 h-3.5 w-3.5" /> Make it my focus
              </Button>
              <Button size="sm" variant="ghost" className="rounded-full" onClick={() => close()}>
                Not now
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Everything was 80% or better. Keep doing what you're doing.</p>
        )}
      </div>
    </section>
  );
}

/** The habit picked to focus on this week. */
export function FocusBanner() {
  const { focus } = useCoach();
  if (!focus) return null;
  return (
    <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-amber-500/10 px-4 py-3 ring-1 ring-amber-500/25" data-testid="banner-focus">
      <Star className="h-4 w-4 shrink-0 fill-amber-500 text-amber-500" />
      <Link href={`/habits/${focus.id}`} className="min-w-0 flex-1 truncate text-sm">
        This week's focus: <b>{focus.emoji} {focus.title}</b>
      </Link>
      <button type="button" onClick={() => saveCoach({ focus: null })} className="pressable -mr-1 rounded-full p-1 text-muted-foreground" aria-label="Clear focus">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Celebrates newly earned achievements with confetti and a sheet. */
export function AchievementWatcher() {
  const { achievements, state, loaded } = useCoach();
  const [fresh, setFresh] = useState<typeof achievements>([]);
  const earned = achievements.filter((a) => a.earned).map((a) => a.id);
  const key = earned.join(",");

  useEffect(() => {
    if (!loaded) return;
    if (!state.seen) {
      // First run: count what's already earned as seen, without fireworks.
      saveCoach({ seen: earned });
      return;
    }
    const seen = new Set(state.seen);
    const news = achievements.filter((a) => a.earned && !seen.has(a.id));
    if (news.length && !fresh.length) {
      setFresh(news);
      confetti();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded, state.seen]);

  const close = () => {
    saveCoach({ seen: Array.from(new Set([...(state.seen ?? []), ...fresh.map((a) => a.id)])) });
    setFresh([]);
  };

  return (
    <Dialog open={fresh.length > 0} onOpenChange={(o) => !o && close()}>
      <DialogSheetContent>
        <DialogHeader className="text-center">
          <DialogTitle className="text-xl">{fresh.length > 1 ? "Achievements unlocked!" : "Achievement unlocked!"}</DialogTitle>
          <DialogDescription>Nice work. See them all in Year in review.</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2.5" data-testid="achievement-unlocked">
          {fresh.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
              <span className="text-3xl">{a.emoji}</span>
              <div>
                <p className="font-semibold">{a.title}</p>
                <p className="text-sm text-muted-foreground">{a.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <Button className="mt-4 h-12 w-full rounded-2xl text-base font-semibold" onClick={close} data-testid="button-achievement-ok">
          Awesome
        </Button>
      </DialogSheetContent>
    </Dialog>
  );
}

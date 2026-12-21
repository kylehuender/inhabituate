import { useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHabits } from "@/lib/useHabits";
import { useCoach } from "@/lib/useCoach";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getAiKey, statsSummary, thisWeekKey, writeLetter } from "@/lib/aiCoach";

/** On Today, when the AI coach is on: this week's letter, or a button to get it. */
export function AiLetterCard() {
  const { habits, skippedByType, profile } = useHabits();
  const { days } = useCoach();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (!profile?.ai?.enabled || !getAiKey()) return null;

  const week = thisWeekKey();
  const letters = profile.ai.letters ?? [];
  const letter = letters.find((l) => l.week === week);

  const write = async () => {
    setBusy(true);
    setError(null);
    try {
      const text = await writeLetter(statsSummary(habits, skippedByType, days, profile.firstName));
      const next = [{ week, text, at: new Date().toISOString() }, ...letters.filter((l) => l.week !== week)].slice(0, 8);
      await apiRequest("PATCH", "/api/auth/profile", { ai: { ...profile.ai, letters: next } });
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="animate-rise-in mt-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/50" data-testid="card-ai-letter">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-primary" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Letter from your coach</p>
      </div>
      {letter ? (
        <>
          <p
            className={`mt-2 whitespace-pre-line text-[15px] leading-relaxed ${open ? "" : "line-clamp-4"}`}
            data-testid="text-ai-letter"
          >
            {letter.text}
          </p>
          <div className="mt-2 flex items-center justify-between">
            <button type="button" className="text-[13px] font-medium text-primary" onClick={() => setOpen((o) => !o)}>
              {open ? "Show less" : "Read it all"}
            </button>
            <button type="button" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground disabled:opacity-50" onClick={write} disabled={busy}>
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> {busy ? "Writing…" : "Rewrite"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-sm text-muted-foreground">Get a short, personal letter about your week, written by Claude from your stats.</p>
          <Button className="mt-3 rounded-full" size="sm" onClick={write} disabled={busy} data-testid="button-write-letter">
            {busy ? "Writing your letter…" : "Write this week's letter"}
          </Button>
        </>
      )}
      {error && (
        <p className="mt-2 text-[13px] text-destructive" data-testid="text-ai-error">
          {error}
        </p>
      )}
    </section>
  );
}

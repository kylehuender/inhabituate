import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useHabits } from "@/lib/useHabits";
import { RATING_LABELS, ratingOn } from "@/lib/periods";
import { closeRating, useRatingTarget } from "@/lib/rating";
import { openWriteIn } from "@/lib/writeIn";
import { cn } from "@/lib/utils";

/** Red → amber → green for 1 → 7. */
export function ratingColor(r: number): string {
  const hue = Math.round(((Math.min(7, Math.max(1, r)) - 1) / 6) * 130);
  return `hsl(${hue} 70% 45%)`;
}

/** A small badge with a rating, e.g. on a done habit. */
export function RatingChip({ rating, onClick, testId }: { rating?: number; onClick?: () => void; testId?: string }) {
  const content = rating ? (
    <span className="tabular text-[12px] font-bold" style={{ color: ratingColor(rating) }}>
      {rating}/7
    </span>
  ) : (
    <span className="text-[11px] font-medium text-muted-foreground">Rate</span>
  );
  if (!onClick) return content;
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable rounded-full px-2 py-1"
      style={rating ? { backgroundColor: `${ratingColor(rating).replace("hsl(", "hsla(").replace(")", " / .12)")}` } : undefined}
      aria-label={rating ? `Showed up ${rating} of 7, change` : "Rate how you showed up"}
      data-testid={testId}
    >
      {content}
    </button>
  );
}

/**
 * "How did you show up?" — slides up after checking off a rated habit.
 * One tap on 1–7 saves it; ignoring it leaves the habit done without a rating.
 */
export function RatingBar() {
  const target = useRatingTarget();
  const { habits, rateHabit } = useHabits();
  const habit = target ? habits.find((h) => h.id === target.habitId) : undefined;
  const current = habit && target ? ratingOn(habit, target.key) : undefined;
  const [hover, setHover] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setHover(null);
    setTouched(false);
  }, [target?.at]);

  // Goes away on its own if ignored (not while you're using it).
  useEffect(() => {
    if (!target || touched) return;
    const id = window.setTimeout(() => {
      closeRating();
      if (habit && !current) rateHabit(habit, target.key, null, !target.thenWriteIn);
      if (habit && target.thenWriteIn) openWriteIn(habit.id, target.key);
    }, 12000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.at, touched]);

  if (!target || !habit) return null;
  const shown = hover ?? current ?? null;

  // Ignore taps in the first moment: a quick extra tap meant for the sheet behind shouldn't rate or skip.
  const tooSoon = () => Date.now() - target.at < 350;

  const pick = (r: number) => {
    if (tooSoon()) return;
    rateHabit(habit, target.key, r, !current && !target.thenWriteIn);
    closeRating();
    if (target.thenWriteIn) openWriteIn(habit.id, target.key);
  };

  return (
    <div
      className="animate-rise-in fixed inset-x-3 z-50 mx-auto max-w-md rounded-3xl bg-card p-4 shadow-2xl ring-1 ring-border"
      style={{ bottom: "calc(80px + env(safe-area-inset-bottom))" }}
      role="dialog"
      aria-label="How did you show up?"
      data-testid="rating-bar"
      onPointerDown={() => setTouched(true)}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">How did you show up?</p>
          <p className="truncate text-xs text-muted-foreground">
            {habit.emoji} {habit.title}
          </p>
          {habit.description && (
            <p className="mt-1 text-[13px] leading-snug text-foreground/80" data-testid="text-rating-description">
              {habit.description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (tooSoon()) return;
            closeRating();
            if (!current) rateHabit(habit, target.key, null, !target.thenWriteIn);
            if (target.thenWriteIn) openWriteIn(habit.id, target.key);
          }}
          className="pressable -mr-1 -mt-1 rounded-full p-1.5 text-muted-foreground"
          aria-label="Skip rating"
          data-testid="button-rating-skip"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7].map((r) => {
          const on = shown !== null && r <= shown;
          return (
            <button
              key={r}
              type="button"
              onClick={() => pick(r)}
              onPointerEnter={() => setHover(r)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(r)}
              className={cn("pressable tabular flex h-11 items-center justify-center rounded-xl text-[15px] font-bold ring-1 transition-colors", on ? "text-white ring-transparent" : "bg-muted/60 text-muted-foreground ring-border")}
              style={on ? { backgroundColor: ratingColor(shown!) } : undefined}
              aria-label={`${r}: ${RATING_LABELS[r - 1]}`}
              aria-pressed={current === r}
              data-testid={`rating-${r}`}
            >
              {r}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Very poor</span>
        <span className="font-semibold" style={shown ? { color: ratingColor(shown) } : undefined} data-testid="text-rating-label">
          {shown ? RATING_LABELS[shown - 1] : "Tap a number"}
        </span>
        <span>Excellent</span>
      </div>
    </div>
  );
}

import { useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { openHabitEditor } from "@/lib/habitEditor";
import { haptic } from "@/lib/useHabits";
import type { HabitWithCompletions } from "@shared/schema";

/** Emoji on a tile tinted with the habit's category colour. */
export function HabitIcon({ habit, size = 44 }: { habit: HabitWithCompletions; size?: number }) {
  const color = habit.category?.color ?? "#8A9690";
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[14px]"
      style={{ width: size, height: size, backgroundColor: `${color}22`, fontSize: size * 0.5 }}
      aria-hidden
    >
      {habit.emoji}
    </span>
  );
}

export function CheckCircle({ checked, disabled }: { checked: boolean; disabled?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        checked ? "animate-check-pop border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30",
        disabled && !checked && "border-dashed",
      )}
      aria-hidden
    >
      {checked && <Check className="h-[18px] w-[18px]" strokeWidth={3} />}
    </span>
  );
}

/**
 * Press-and-hold detection that leaves taps and scrolling alone.
 * Returns props for the element and a check to call at the top of its click handler.
 */
function useLongPress(onLongPress: () => void, ms = 500) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    props: {
      onPointerDown: (e: React.PointerEvent) => {
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          haptic();
          onLongPress();
        }, ms);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
    /** True (once) if this click is the end of a long press and should be ignored. */
    consumed: () => {
      const f = fired.current;
      fired.current = false;
      return f;
    },
  };
}

/**
 * One habit in a checklist. Tapping the row toggles it; pressing and
 * holding opens its edit sheet.
 * `leaveOnCheck` plays a short slide-away before reporting the check
 * (used on Today, where done habits disappear).
 */
export function HabitRow({
  habit,
  checked,
  onToggle,
  disabled = false,
  meta,
  trailing,
  leaveOnCheck = false,
}: {
  habit: HabitWithCompletions;
  checked: boolean;
  onToggle: (next: boolean) => void;
  disabled?: boolean;
  meta?: ReactNode;
  trailing?: ReactNode;
  leaveOnCheck?: boolean;
}) {
  const [leaving, setLeaving] = useState(false);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const shown = optimistic ?? checked;
  const hold = useLongPress(() => openHabitEditor(habit.id));

  const handle = () => {
    if (hold.consumed()) return;
    if (disabled || leaving) return;
    const next = !checked;
    if (leaveOnCheck && next) {
      setOptimistic(true);
      setLeaving(true);
      window.setTimeout(() => onToggle(true), 380);
    } else {
      onToggle(next);
    }
  };

  return (
    <div
      {...hold.props}
      className={cn("flex select-none items-center gap-3 px-3.5 py-2.5 [-webkit-touch-callout:none]", leaving && "animate-row-leave", disabled && "opacity-45")}
      data-testid={`habit-item-${habit.id}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={shown}
        aria-disabled={disabled}
        onClick={handle}
        className="pressable flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left"
        data-testid={`checkbox-habit-${habit.id}`}
      >
        <HabitIcon habit={habit} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug">
            {habit.title}
          </span>
          {(meta || habit.category) && (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              {habit.category && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: habit.category.color }} />}
              {meta ?? habit.category?.name}
            </span>
          )}
        </span>
      </button>
      {trailing}
      <button type="button" tabIndex={-1} aria-hidden onClick={handle} className="pressable -mr-1 p-1">
        <CheckCircle checked={shown} disabled={disabled} />
      </button>
    </div>
  );
}

/** Rounded card holding a list of rows separated by hairlines. */
export function RowGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50", className)}>{children}</div>;
}

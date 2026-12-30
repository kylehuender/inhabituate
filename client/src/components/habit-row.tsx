import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { BarChart3, Check, CircleSlash, EyeOff, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { openHabitEditor, setOpenRow, useOpenRow } from "@/lib/habitEditor";
import { haptic } from "@/lib/useHabits";
import type { HabitWithCompletions } from "@shared/schema";
import { compactAmount, type Progress } from "@/lib/periods";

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

export function CheckCircle({ checked, disabled, progress }: { checked: boolean; disabled?: boolean; progress?: Progress }) {
  if (!checked && progress && progress.target > 1) {
    // "N times a week": a ring that fills as days are checked.
    const r = 13;
    const c = 2 * Math.PI * r;
    return (
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center" aria-hidden>
        <svg viewBox="0 0 32 32" className="absolute inset-0 -rotate-90">
          <circle cx="16" cy="16" r={r} fill="none" strokeWidth="3" className="stroke-muted-foreground/25" />
          <circle
            cx="16"
            cy="16"
            r={r}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-primary transition-[stroke-dashoffset] duration-300"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - progress.count / progress.target)}
          />
        </svg>
        <span className="tabular text-[11px] font-bold">
          {progress.target > 9 ? compactAmount(progress.count) : `${progress.count}/${progress.target}`}
        </span>
      </span>
    );
  }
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

const ACTION_W = 76;
const RIGHT_OPEN = ACTION_W; // swipe right: Stats

/**
 * Swipe and press-and-hold for a habit row.
 * Swipe left reveals Edit and Delete, swipe right reveals Stats, and
 * holding opens the edit sheet. Vertical drags are left to the page.
 */
/** Narrower buttons when four share the row. */
export const actionWidth = (leftActions: number) => (leftActions >= 4 ? 68 : leftActions === 1 ? 88 : ACTION_W);

function useRowGestures(habitId: string, leftActions = 2) {
  const LEFT_OPEN = -actionWidth(leftActions) * leftActions; // swipe left: Skip + Hide (or Edit)
  const openRow = useOpenRow();
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef<{ x: number; y: number; base: number; mode: "pending" | "swipe" | "scroll" } | null>(null);
  const hold = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const rowRef = useRef<HTMLDivElement>(null);

  const snap = (to: number) => {
    setOffset(to);
    if (to !== 0) setOpenRow(habitId);
    else if (openRow === habitId) setOpenRow(null);
  };

  // Another row opened, or an action ran: close this one.
  useEffect(() => {
    if (openRow !== habitId && offset !== 0 && !dragging) setOffset(0);
  }, [openRow, habitId, offset, dragging]);

  // A touch anywhere else closes an open row.
  useEffect(() => {
    if (offset === 0 || dragging) return;
    const onDown = (e: PointerEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) snap(0);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  });

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current);
    hold.current = null;
  };

  const props = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      g.current = { x: e.clientX, y: e.clientY, base: offset, mode: "pending" };
      suppressClick.current = false;
      cancelHold();
      if (offset === 0) {
        hold.current = window.setTimeout(() => {
          hold.current = null;
          if (g.current?.mode !== "pending") return;
          suppressClick.current = true;
          g.current = null;
          haptic();
          openHabitEditor(habitId);
        }, 500);
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = g.current;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (s.mode === "pending") {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          s.mode = "swipe";
          cancelHold();
          setDragging(true);
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        } else if (Math.abs(dy) > 8) {
          s.mode = "scroll";
          cancelHold();
        }
      }
      if (s.mode === "swipe") {
        let next = s.base + dx;
        // Rubber-band past the buttons.
        if (next < LEFT_OPEN) next = LEFT_OPEN + (next - LEFT_OPEN) / 3;
        if (next > RIGHT_OPEN) next = RIGHT_OPEN + (next - RIGHT_OPEN) / 3;
        setOffset(next);
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      cancelHold();
      const s = g.current;
      g.current = null;
      if (s?.mode !== "swipe") return;
      suppressClick.current = true;
      setDragging(false);
      const moved = e.clientX - s.x;
      const cur = s.base + moved;
      if (cur < LEFT_OPEN / 2 || (moved < -40 && s.base === 0)) snap(LEFT_OPEN);
      else if (cur > RIGHT_OPEN / 2 || (moved > 40 && s.base === 0)) snap(RIGHT_OPEN);
      else snap(0);
    },
    onPointerCancel: () => {
      cancelHold();
      if (g.current?.mode === "swipe") {
        setDragging(false);
        snap(g.current.base);
      }
      g.current = null;
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  /** Call at the start of a tap: true if the tap should be ignored. */
  const swallowTap = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return true;
    }
    if (offset !== 0) {
      snap(0);
      return true;
    }
    return false;
  };

  return { rowRef, props, offset, dragging, swallowTap, close: () => snap(0) };
}

function SwipeAction({
  label,
  icon,
  className,
  onClick,
  testId,
  width = ACTION_W,
}: {
  label: string;
  icon: ReactNode;
  className: string;
  onClick: () => void;
  testId: string;
  width?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex h-full flex-col items-center justify-center gap-1 px-1 text-center text-[12px] font-semibold leading-tight text-white", className)}
      style={{ width }}
      data-testid={testId}
    >
      {icon}
      {label}
    </button>
  );
}

/**
 * One habit in a checklist. Tapping the row toggles it. Swipe left for
 * Edit and Delete, right for Stats, or press and hold to edit.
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
  progress,
  onMiss,
  onNoChance,
  showArea = true,
  flag,
}: {
  habit: HabitWithCompletions;
  checked: boolean;
  onToggle: (next: boolean) => void;
  disabled?: boolean;
  meta?: ReactNode;
  trailing?: ReactNode;
  leaveOnCheck?: boolean;
  /** For "N times a week" habits: shows N/target instead of a plain circle. */
  progress?: Progress;
  /** Adds a "Hide" swipe action: marks the habit missed for this period (counts against the grade). */
  onMiss?: () => void;
  /** Adds a "Skip" swipe action: the period doesn't count for or against the grade. */
  onNoChance?: () => void;
  /** Show the area's colour dot and name under the title (off where the list is already grouped). */
  showArea?: boolean;
  /** A small marker on the icon, e.g. "missed last time". */
  flag?: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [, navigate] = useLocation();
  const shown = optimistic ?? checked;
  // Swipe left: "this isn't happening" actions; Edit only where there are none (hold to edit anywhere).
  const leftCount = Math.max(1, (onMiss ? 1 : 0) + (onNoChance ? 1 : 0));
  const aw = actionWidth(leftCount);
  const gest = useRowGestures(habit.id, leftCount);

  const handle = () => {
    if (disabled || leaving) return;
    const next = !checked;
    if (habit.amount) {
      onToggle(next); // opens the amount sheet
      return;
    }
    if (leaveOnCheck && next) {
      setOptimistic(true);
      setLeaving(true);
      window.setTimeout(() => onToggle(true), 380);
    } else {
      onToggle(next);
    }
  };

  return (
    <div ref={gest.rowRef} className={cn("relative overflow-hidden", leaving && "animate-row-leave")} data-testid={`habit-item-${habit.id}`}>
      {gest.offset !== 0 && (
        <div className="absolute inset-0 flex justify-between" aria-hidden={gest.offset === 0}>
          <SwipeAction
            label="Stats"
            icon={<BarChart3 className="h-5 w-5" />}
            className="bg-primary"
            onClick={() => {
              gest.close();
              navigate(`/habits/${habit.id}`);
            }}
            testId={`swipe-stats-${habit.id}`}
          />
          <div className="flex">
            {onNoChance && (
              <SwipeAction
                label="Skip"
                icon={<CircleSlash className="h-5 w-5" />}
                className="bg-sky-600"
                width={aw}
                onClick={() => {
                  gest.close();
                  onNoChance();
                }}
                testId={`swipe-nochance-${habit.id}`}
              />
            )}
            {onMiss && (
              <SwipeAction
                label="Hide"
                icon={<EyeOff className="h-5 w-5" />}
                className="bg-orange-500"
                onClick={() => {
                  gest.close();
                  onMiss();
                }}
                testId={`swipe-miss-${habit.id}`}
              width={aw}
              />
            )}
            {!onMiss && !onNoChance && (
              <SwipeAction
                label="Edit"
                icon={<Pencil className="h-5 w-5" />}
                className="bg-slate-500"
                onClick={() => {
                  gest.close();
                  openHabitEditor(habit.id);
                }}
                testId={`swipe-edit-${habit.id}`}
                width={aw}
              />
            )}
          </div>
        </div>
      )}
      <div
        {...gest.props}
        onClickCapture={(e) => {
          // A tap that ends a swipe or hold, or closes an open row, does nothing else.
          if (gest.swallowTap()) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={cn(
          "relative flex select-none items-center gap-3 bg-card px-3.5 py-2.5 [-webkit-touch-callout:none] [touch-action:pan-y]",
          !gest.dragging && "transition-transform duration-200 ease-out",
          disabled && "[&>*]:opacity-45",
        )}
        style={{ transform: gest.offset ? `translateX(${gest.offset}px)` : undefined }}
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
          <span className="relative">
            <HabitIcon habit={habit} />
            {flag}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[15px] font-semibold leading-snug">
              {habit.title}
            </span>
            {habit.description && (
              <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted-foreground" data-testid={`text-description-${habit.id}`}>
                {habit.description}
              </span>
            )}
            {(() => {
              const area = showArea && habit.category ? habit.category : null;
              const count =
                progress && progress.target > 1
                  ? habit.amount
                    ? `${compactAmount(progress.count)} of ${compactAmount(progress.target)} ${habit.amount.unit}`
                    : `${progress.count} of ${progress.target} days this week`
                  : "";
              const body = meta ?? ([count, area?.name].filter(Boolean).join(" · ") || null);
              if (!body) return null;
              return (
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  {area && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: area.color }} />}
                  {body}
                </span>
              );
            })()}
          </span>
        </button>
        {trailing}
        <button type="button" tabIndex={-1} aria-hidden onClick={handle} className="pressable -mr-1 p-1">
          <CheckCircle checked={shown} disabled={disabled} progress={progress} />
        </button>
      </div>
    </div>
  );
}

/** Rounded card holding a list of rows separated by hairlines. */
export function RowGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50", className)}>{children}</div>;
}

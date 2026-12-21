import { calculateGrade, gradeHex } from "@/lib/gradeUtils";
import { cn } from "@/lib/utils";

/** Ring that fills with the percentage, letter grade in the middle. */
export function GradeRing({
  percentage,
  size = 96,
  stroke,
  showPct = true,
  empty = false,
  onDark = false,
  className,
}: {
  percentage: number;
  size?: number;
  stroke?: number;
  showPct?: boolean;
  /** Nothing to grade yet: show a dash instead of an F. */
  empty?: boolean;
  /** Drawn on a coloured background (white ring). */
  onDark?: boolean;
  className?: string;
}) {
  const sw = stroke ?? Math.max(4, size * 0.09);
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const pct = empty ? 0 : Math.max(0, Math.min(100, percentage));
  const color = onDark ? "#ffffff" : gradeHex(pct);
  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={onDark ? "rgba(255,255,255,.22)" : "hsl(var(--muted))"} strokeWidth={sw} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1), stroke 300ms" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className="font-bold tracking-tight"
          style={{ fontSize: size * 0.3, color: onDark ? "#fff" : empty ? "hsl(var(--muted-foreground))" : color }}
          data-testid="text-grade"
        >
          {empty ? "–" : calculateGrade(pct)}
        </span>
        {showPct && size >= 64 && (
          <span className={cn("tabular mt-1 font-medium", onDark ? "text-white/80" : "text-muted-foreground")} style={{ fontSize: Math.max(10, size * 0.12) }}>
            {empty ? "—" : `${pct}%`}
          </span>
        )}
      </div>
    </div>
  );
}

/** Small pill: letter grade + percentage. */
export function GradeChip({ percentage, empty = false, className }: { percentage: number; empty?: boolean; className?: string }) {
  const color = gradeHex(percentage);
  return (
    <span
      className={cn("tabular inline-flex h-7 min-w-[3.25rem] items-center justify-center gap-1 rounded-full px-2 text-xs font-semibold", className)}
      style={empty ? undefined : { backgroundColor: `${color}1A`, color }}
    >
      {empty ? (
        <span className="text-muted-foreground">New</span>
      ) : (
        <>
          <span className="text-[13px]">{calculateGrade(percentage)}</span>
          <span className="opacity-75">{percentage}%</span>
        </>
      )}
    </span>
  );
}

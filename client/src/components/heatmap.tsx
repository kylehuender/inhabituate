import { useEffect, useMemo, useRef } from "react";
import { addDaysTo, dateKey, parseDateKey } from "@/lib/periods";
import { cn } from "@/lib/utils";

/** A cell's state: a fraction 0..1, "off" (not due / before start) or "future". */
export type HeatValue = number | "off" | "future" | "skipped";

const LEVELS = ["bg-primary/15", "bg-primary/35", "bg-primary/60", "bg-primary/85", "bg-primary"];

function cellClass(v: HeatValue) {
  if (v === "future") return "bg-transparent ring-1 ring-inset ring-border/40";
  if (v === "off") return "bg-muted/50";
  if (v === "skipped") return "bg-muted ring-1 ring-inset ring-dashed ring-muted-foreground/30";
  if (v <= 0) return "bg-muted-foreground/15";
  if (v >= 1) return LEVELS[4];
  return LEVELS[Math.min(3, Math.floor(v * 4))];
}

/**
 * GitHub-style grid for one year: a column per week (Monday on top), a square per day.
 * Scrolls sideways and starts at the most recent weeks.
 */
export function YearHeatmap({ year, valueFor, testId }: { year: number; valueFor: (key: string) => HeatValue; testId?: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const weeks = useMemo(() => {
    const jan1 = new Date(year, 0, 1);
    const start = addDaysTo(jan1, -((jan1.getDay() + 6) % 7)); // back to Monday
    const out: { key: string; inYear: boolean }[][] = [];
    for (let d = start; d.getFullYear() <= year; ) {
      const col: { key: string; inYear: boolean }[] = [];
      for (let i = 0; i < 7; i++, d = addDaysTo(d, 1)) col.push({ key: dateKey(d), inYear: d.getFullYear() === year });
      out.push(col);
      if (d.getFullYear() > year) break;
    }
    return out;
  }, [year]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const today = dateKey(new Date());
    const idx = weeks.findIndex((w) => w.some((c) => c.key === today));
    el.scrollLeft = idx < 0 ? (year < new Date().getFullYear() ? el.scrollWidth : 0) : Math.max(0, idx * 14 - el.clientWidth + 60);
  }, [weeks, year]);

  return (
    <div className="rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border/50" data-testid={testId}>
      <div ref={scroller} className="no-scrollbar overflow-x-auto">
        <div className="inline-block">
          <div className="mb-1 flex gap-[3px] text-[9px] text-muted-foreground">
            {weeks.map((w, i) => {
              const first = w.find((c) => c.inYear && parseDateKey(c.key).getDate() <= 7 && parseDateKey(c.key).getDay() === 1) ?? null;
              const label = i === 0 || first ? parseDateKey((first ?? w.find((c) => c.inYear) ?? w[0]).key).toLocaleDateString(undefined, { month: "short" }) : "";
              return (
                <span key={i} className="w-[11px] overflow-visible whitespace-nowrap">
                  {label}
                </span>
              );
            })}
          </div>
          <div className="flex gap-[3px]">
            {weeks.map((w, i) => (
              <div key={i} className="flex flex-col gap-[3px]">
                {w.map((c) => (
                  <span
                    key={c.key}
                    title={c.key}
                    className={cn("h-[11px] w-[11px] rounded-[3px]", c.inYear ? cellClass(valueFor(c.key)) : "bg-transparent")}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        Less
        <span className="h-[10px] w-[10px] rounded-[3px] bg-muted-foreground/15" />
        {LEVELS.map((l) => (
          <span key={l} className={cn("h-[10px] w-[10px] rounded-[3px]", l)} />
        ))}
        More
      </div>
    </div>
  );
}

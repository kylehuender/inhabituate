import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app-shell";
import { HabitIcon } from "@/components/habit-row";
import { useHabits, haptic } from "@/lib/useHabits";
import { cn } from "@/lib/utils";
import type { HabitType, HabitWithCompletions } from "@shared/schema";

const TYPES: { v: HabitType; label: string }[] = [
  { v: "daily", label: "Daily" },
  { v: "weekly", label: "Weekly" },
  { v: "monthly", label: "Monthly" },
  { v: "quarterly", label: "Quarterly" },
];


/** Drag habits by their handle to change the order they appear in everywhere. */
export default function ReorderPage({ initial }: { initial?: string }) {
  const { habits, reorder } = useHabits();
  const [type, setType] = useState<HabitType>(initial === "weekly" || initial === "monthly" || initial === "quarterly" ? initial : "daily");
  const [items, setItems] = useState<HabitWithCompletions[]>([]);
  const [drag, setDrag] = useState<{ id: string; startY: number; startIndex: number; dy: number } | null>(null);
  const rowH = useRef(60);
  const listRef = useRef<HTMLDivElement>(null);

  // Load the list for the chosen type (but not mid-drag).
  useEffect(() => {
    if (!drag) setItems(habits.filter((h) => h.type === type));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits, type]);

  const onDown = (e: React.PointerEvent, id: string) => {
    const index = items.findIndex((h) => h.id === id);
    const row = listRef.current?.querySelector<HTMLElement>(`[data-row="${id}"]`);
    if (row) rowH.current = row.offsetHeight;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    haptic();
    setDrag({ id, startY: e.clientY, startIndex: index, dy: 0 });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    const target = Math.max(0, Math.min(items.length - 1, drag.startIndex + Math.round(dy / rowH.current)));
    const cur = items.findIndex((h) => h.id === drag.id);
    if (target !== cur) {
      const next = [...items];
      const [moved] = next.splice(cur, 1);
      next.splice(target, 0, moved);
      setItems(next);
      haptic();
    }
    setDrag({ ...drag, dy });
  };

  const onUp = () => {
    if (!drag) return;
    const moved = items.findIndex((h) => h.id === drag.id) !== drag.startIndex;
    setDrag(null);
    if (moved) reorder.mutate(items.map((h) => h.id));
  };

  return (
    <>
      <PageHeader
        title="Reorder"
        back={initial ? { href: `/${initial}`, label: TYPES.find((t) => t.v === initial)?.label ?? "Back" } : { href: "/settings", label: "Settings" }}
      />
      <PageBody>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1" role="radiogroup">
          {TYPES.map((t) => (
            <button
              key={t.v}
              type="button"
              role="radio"
              aria-checked={type === t.v}
              onClick={() => setType(t.v)}
              className={cn(
                "pressable h-9 rounded-lg text-sm font-medium",
                type === t.v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
              )}
              data-testid={`reorder-type-${t.v}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="mt-3 px-1 text-xs text-muted-foreground">Drag the handle to move a habit. The order is used on every screen.</p>

        <div ref={listRef} className="mt-3 divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50" data-testid="reorder-list">
          {items.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">No {type} habits yet.</p>}
          {items.map((h, i) => {
            const isDragging = drag?.id === h.id;
            const offset = isDragging ? drag.dy - (i - drag.startIndex) * rowH.current : 0;
            return (
              <div
                key={h.id}
                data-row={h.id}
                className={cn("relative flex items-center gap-3 bg-card py-2.5 pl-3.5 pr-1", isDragging && "z-10 shadow-lg ring-1 ring-border")}
                style={{ transform: offset ? `translateY(${offset}px)` : undefined }}
              >
                <HabitIcon habit={h} size={38} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{h.title}</span>
                <button
                  type="button"
                  aria-label={`Move ${h.title}`}
                  className="flex h-11 w-11 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
                  onPointerDown={(e) => onDown(e, h.id)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  data-testid={`drag-${h.id}`}
                >
                  <GripVertical className="h-5 w-5" />
                </button>
              </div>
            );
          })}
        </div>
      </PageBody>
    </>
  );
}

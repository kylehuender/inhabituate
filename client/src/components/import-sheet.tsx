import { useMemo, useState } from "react";
import { ClipboardPaste, Star } from "lucide-react";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useHabits } from "@/lib/useHabits";
import { parsePlan, type ParseResult } from "@/lib/importHabits";
import { TYPE_LABEL } from "@/lib/periods";
import { cn } from "@/lib/utils";

type Row = ParseResult["habits"][number] & { include: boolean; duplicate: boolean };

const EXAMPLE = `1. Health
Feel strong and rested.
Daily: Meditate for five minutes.
Weekly: Complete three workouts.

2. Relationships
Daily: Write down one thing you appreciate about someone.
Monthly: Plan a day out with a friend.`;

/** Paste a habit plan, check the preview, and add everything at once. */
export function ImportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { habits, importHabits } = useHabits();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<{ areas: ParseResult["areas"]; rows: Row[]; skipped: string[] } | null>(null);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setParsed(null);
      setText("");
    }
  };

  const preview = () => {
    const r = parsePlan(text);
    const existing = new Set(habits.map((h) => h.title.trim().toLowerCase()));
    setParsed({
      areas: r.areas,
      skipped: r.skipped,
      rows: r.habits.map((h) => {
        const duplicate = existing.has(h.title.toLowerCase());
        return { ...h, include: !duplicate, duplicate };
      }),
    });
  };

  const paste = async () => {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      toast({ title: "Couldn't read the clipboard", description: "Press and hold in the box and choose Paste instead." });
    }
  };

  const update = (i: number, patch: Partial<Row>) => setParsed((p) => (p ? { ...p, rows: p.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) } : p));
  const setAll = (fn: (r: Row, i: number, rows: Row[]) => Partial<Row>) =>
    setParsed((p) => (p ? { ...p, rows: p.rows.map((r, i, rows) => ({ ...r, ...fn(r, i, rows) })) } : p));

  const rows = parsed?.rows ?? [];
  const chosen = rows.filter((r) => r.include);
  const coreDaily = chosen.filter((r) => r.type === "daily" && !r.bonus).length;
  const groups = useMemo(() => {
    const names = [...(parsed?.areas.map((a) => a.name) ?? []), null];
    return names
      .map((name) => ({ name, area: parsed?.areas.find((a) => a.name === name) ?? null, items: rows.map((r, i) => ({ r, i })).filter(({ r }) => r.area === name) }))
      .filter((g) => g.items.length);
  }, [parsed, rows]);

  const submit = () => {
    const usedAreas = new Set(chosen.map((r) => r.area).filter(Boolean));
    importHabits.mutate(
      {
        categories: (parsed?.areas ?? []).filter((a) => usedAreas.has(a.name)).map((a) => ({ name: a.name, color: a.color, emoji: a.emoji, description: a.description })),
        habits: chosen.map((r) => ({
          title: r.title,
          emoji: r.emoji,
          type: r.type,
          categoryId: null,
          category: r.area,
          amount: r.amount,
          prompt: r.prompt,
          dayOne: r.dayOne,
          situational: r.situational,
          rate: r.rate,
          bonus: r.bonus,
          timeOfDay: r.timeOfDay,
        })),
      },
      {
        onSuccess: (res) => {
          toast({
            title: `Added ${res.added} habit${res.added === 1 ? "" : "s"}`,
            description: res.categories ? `And ${res.categories} new area${res.categories === 1 ? "" : "s"}. Tap any habit to fine-tune it.` : "Tap any habit to fine-tune it.",
          });
          close(false);
        },
        onError: () => toast({ title: "Couldn't add those habits", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogSheetContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl">Import habits</DialogTitle>
          <DialogDescription>
            {parsed ? "Check what will be added. Tap ⭐ to make a habit a bonus." : "Paste a list. Numbered headings become areas; lines starting with Daily:, Weekly:, Monthly: or Quarterly: become habits."}
          </DialogDescription>
        </DialogHeader>

        {!parsed ? (
          <div className="mt-4 space-y-3">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={EXAMPLE}
              rows={12}
              className="rounded-2xl font-mono text-[13px]"
              data-testid="input-import-text"
            />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-2xl" onClick={paste} data-testid="button-import-paste">
                <ClipboardPaste className="mr-2 h-4 w-4" /> Paste
              </Button>
              <Button className="h-12 rounded-2xl font-semibold" onClick={preview} disabled={!text.trim()} data-testid="button-import-preview">
                Preview
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Everything stays on this phone. Amounts ("20 minutes", "three workouts"), write-ups ("Write down…"), Day One and "when it comes up" habits are spotted from the wording.</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-4 space-y-3">
            <p className="rounded-2xl bg-muted p-4 text-sm">No habits found. Start each one with Daily:, Weekly:, Monthly: or Quarterly:.</p>
            <Button variant="secondary" className="h-12 w-full rounded-2xl" onClick={() => setParsed(null)}>
              Back
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded-2xl bg-muted/60 p-3 text-sm" data-testid="text-import-summary">
              <b>{chosen.length}</b> habits in <b>{new Set(chosen.map((r) => r.area).filter(Boolean)).size}</b> areas ·{" "}
              {(["daily", "weekly", "monthly", "quarterly"] as const)
                .map((t) => [t, chosen.filter((r) => r.type === t).length] as const)
                .filter(([, n]) => n)
                .map(([t, n]) => `${n} ${t}`)
                .join(", ")}
              {coreDaily > 12 && (
                <p className="mt-2 text-[13px] leading-snug text-amber-800 dark:text-amber-300" data-testid="text-import-warning">
                  {coreDaily} daily habits will decide each day's grade. Consider keeping a few core and making the rest bonus.
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="pressable rounded-full bg-card px-2.5 py-1 text-xs font-medium ring-1 ring-border"
                  onClick={() =>
                    setAll((r, i, all) => {
                      // One daily habit per area stays core; the rest of the daily ones become bonus.
                      if (r.type !== "daily") return { bonus: false };
                      const firstInArea = all.findIndex((x) => x.include && x.type === "daily" && x.area === r.area);
                      return { bonus: firstInArea !== i };
                    })
                  }
                  data-testid="button-import-suggest"
                >
                  Suggest: 1 daily core per area
                </button>
                <button type="button" className="pressable rounded-full bg-card px-2.5 py-1 text-xs font-medium ring-1 ring-border" onClick={() => setAll(() => ({ bonus: false }))} data-testid="button-import-all-core">
                  All core
                </button>
              </div>
            </div>

            {groups.map((g) => (
              <div key={g.name ?? "none"}>
                <p className="mb-1 px-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {g.area?.emoji} {g.name ?? "No area"}
                </p>
                {g.area?.description && <p className="-mt-0.5 mb-1.5 px-1 text-xs text-muted-foreground">{g.area.description}</p>}
                <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card ring-1 ring-border/50">
                  {g.items.map(({ r, i }) => (
                    <div key={i} className={cn("flex items-center gap-2.5 px-3 py-2.5", !r.include && "opacity-45")} data-testid={`import-row-${i}`}>
                      <input
                        type="checkbox"
                        checked={r.include}
                        onChange={(e) => update(i, { include: e.target.checked })}
                        className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                        aria-label={`Include ${r.title}`}
                      />
                      <span className="text-xl leading-none">{r.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium leading-snug">{r.title}</span>
                        <span className="mt-0.5 flex flex-wrap gap-1 text-[11px] text-muted-foreground">
                          <Chip>{TYPE_LABEL[r.type]}</Chip>
                          {r.amount && (
                            <Chip>
                              {r.amount.target} {r.amount.unit}
                            </Chip>
                          )}
                          {r.prompt && <Chip>✍️ Write-in</Chip>}
                          {r.dayOne && <Chip>📓 Day One</Chip>}
                          {r.situational && <Chip>When it comes up</Chip>}
                          {r.rate && <Chip>Rated 1–7</Chip>}
                          {r.timeOfDay && <Chip>{r.timeOfDay === "morning" ? "🌅 Morning" : r.timeOfDay === "evening" ? "🌙 Evening" : "☀️ Afternoon"}</Chip>}
                          {r.duplicate && <Chip>Already added</Chip>}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => update(i, { bonus: !r.bonus })}
                        className={cn("pressable flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-semibold", r.bonus ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-muted text-muted-foreground")}
                        aria-pressed={r.bonus}
                        aria-label={r.bonus ? "Bonus habit" : "Core habit"}
                        data-testid={`import-bonus-${i}`}
                      >
                        <Star className={cn("h-3.5 w-3.5", r.bonus && "fill-amber-500 text-amber-500")} />
                        {r.bonus ? "Bonus" : "Core"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {parsed.skipped.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Not understood (left out): {parsed.skipped.slice(0, 3).join(" · ")}
                {parsed.skipped.length > 3 ? ` and ${parsed.skipped.length - 3} more` : ""}
              </p>
            )}

            <div className="sticky bottom-0 -mx-1 grid grid-cols-[auto_1fr] gap-2 bg-background/95 px-1 pb-1 pt-2 backdrop-blur">
              <Button variant="secondary" className="h-12 rounded-2xl" onClick={() => setParsed(null)} data-testid="button-import-back">
                Back
              </Button>
              <Button className="h-12 rounded-2xl font-semibold" onClick={submit} disabled={!chosen.length || importHabits.isPending} data-testid="button-import-add">
                Add {chosen.length} habit{chosen.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        )}
      </DialogSheetContent>
    </Dialog>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-muted px-1.5 py-px">{children}</span>;
}

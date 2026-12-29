import { useEffect, useState } from "react";
import { BookOpen, Check } from "lucide-react";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useHabits } from "@/lib/useHabits";
import { isDone, periodFromKey, periodKeyFor } from "@/lib/periods";
import { closeWriteIn, useWriteInTarget } from "@/lib/writeIn";
import { dayOneEntry, openDayOne } from "@/lib/dayOne";

/** Check off a write-in habit with an answer, and optionally carry it to Day One. */
export function WriteInSheet() {
  const target = useWriteInTarget();
  const { habits, saveText, toggle } = useHabits();
  const habit = target ? habits.find((h) => h.id === target.habitId) : undefined;
  const key = target?.key ?? "";
  const saved = habit?.completions.find((c) => c.date === key)?.text ?? "";
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [habit?.id, key, saved]);
  if (!habit) return <Dialog open={false} />;

  const done = isDone(habit, key);
  const current = key === periodKeyFor(habit.type, new Date());
  const p = periodFromKey(habit.type, key);
  const when = current ? (habit.type === "daily" ? "Today" : `This ${habit.type === "weekly" ? "week" : habit.type === "monthly" ? "month" : "quarter"}`) : p.label;
  const question = habit.prompt && habit.prompt !== habit.title ? habit.prompt : null;

  const save = (alsoDayOne: boolean) => {
    saveText(habit, key, text);
    closeWriteIn();
    if (alsoDayOne) openDayOne(dayOneEntry(habit, text, p.start > new Date() ? new Date() : current ? new Date() : p.start));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && closeWriteIn()}>
      <DialogSheetContent>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl">
            {habit.emoji} {habit.title}
          </DialogTitle>
          <DialogDescription>{when}</DialogDescription>
          {habit.description && <p className="pt-1 text-sm text-muted-foreground" data-testid="text-writein-description">{habit.description}</p>}
        </DialogHeader>
        {(habit.prompt || !habit.dayOne) && (
          <div className="mt-4">
            {question && <p className="mb-2 text-[15px] font-medium">{question}</p>}
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={habit.prompt ? "Write it down…" : "Add a note (optional)"}
              rows={5}
              maxLength={2000}
              className="rounded-2xl text-base"
              autoFocus
              data-testid="input-write-in"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">Saved on this phone with the check-off. You'll find past answers on the habit's page.</p>
          </div>
        )}
        <div className="mt-4 space-y-2">
          {habit.dayOne && (
            <Button className="h-12 w-full rounded-2xl font-semibold" onClick={() => save(true)} data-testid="button-write-in-dayone">
              <BookOpen className="mr-2 h-4 w-4" /> {done ? "Save and open Day One" : "Check off and open Day One"}
            </Button>
          )}
          <Button
            variant={habit.dayOne ? "secondary" : "default"}
            className="h-12 w-full rounded-2xl font-semibold"
            onClick={() => save(false)}
            data-testid="button-write-in-save"
          >
            <Check className="mr-2 h-4 w-4" /> {done ? "Save" : "Check off"}
          </Button>
          {done && (
            <Button
              variant="ghost"
              className="h-11 w-full rounded-2xl text-muted-foreground"
              onClick={() => {
                toggle(habit.id, key, false);
                closeWriteIn();
              }}
              data-testid="button-write-in-uncheck"
            >
              Uncheck
            </Button>
          )}
        </div>
      </DialogSheetContent>
    </Dialog>
  );
}

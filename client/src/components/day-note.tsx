import { useEffect, useState } from "react";
import { NotebookPen } from "lucide-react";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useHabits } from "@/lib/useHabits";
import { parseDateKey } from "@/lib/periods";

/** A one-line note for a day ("sick", "travelling") with a sheet to edit it. */
export function DayNote({ date, className }: { date: string; className?: string }) {
  const { notes, setNote } = useHabits();
  const note = notes[date] ?? "";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(note);
  useEffect(() => {
    if (open) setText(note);
  }, [open, note]);

  const label = parseDateKey(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const save = (value: string) => {
    setNote.mutate({ date, text: value });
    setOpen(false);
  };

  return (
    <>
      {note ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`pressable flex w-full items-start gap-2.5 rounded-2xl bg-card px-4 py-3 text-left shadow-sm ring-1 ring-border/50 ${className ?? ""}`}
          data-testid="day-note"
        >
          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm">{note}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`pressable inline-flex items-center gap-1.5 px-1 text-[13px] font-medium text-muted-foreground ${className ?? ""}`}
          data-testid="button-add-note"
        >
          <NotebookPen className="h-3.5 w-3.5" /> Add a note for this day
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogSheetContent>
          <DialogHeader className="text-left">
            <DialogTitle className="text-xl">Note</DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            rows={4}
            autoFocus
            placeholder="Sick, travelling, great workout…"
            className="mt-3 w-full resize-none rounded-2xl bg-muted p-3.5 text-base outline-none ring-1 ring-border focus:ring-2 focus:ring-primary"
            data-testid="input-note"
          />
          <div className="mt-3 flex gap-2">
            {note && (
              <Button type="button" variant="outline" className="h-12 flex-1 rounded-2xl text-destructive" onClick={() => save("")} data-testid="button-delete-note">
                Delete
              </Button>
            )}
            <Button type="button" className="h-12 flex-[2] rounded-2xl text-base font-semibold" onClick={() => save(text)} data-testid="button-save-note">
              Save
            </Button>
          </div>
        </DialogSheetContent>
      </Dialog>
    </>
  );
}

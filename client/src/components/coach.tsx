import { useEffect, useState } from "react";
import { Dialog, DialogDescription, DialogHeader, DialogSheetContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { saveCoach, useCoach } from "@/lib/useCoach";
import { confetti } from "@/lib/confetti";

/** Celebrates newly earned achievements with confetti and a sheet. */
export function AchievementWatcher() {
  const { achievements, state, loaded } = useCoach();
  const [fresh, setFresh] = useState<typeof achievements>([]);
  const earned = achievements.filter((a) => a.earned).map((a) => a.id);
  const key = earned.join(",");

  useEffect(() => {
    if (!loaded) return;
    if (!state.seen) {
      // First run: count what's already earned as seen, without fireworks.
      saveCoach({ seen: earned });
      return;
    }
    const seen = new Set(state.seen);
    const news = achievements.filter((a) => a.earned && !seen.has(a.id));
    if (news.length && !fresh.length) {
      setFresh(news);
      confetti();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded, state.seen]);

  const close = () => {
    saveCoach({ seen: Array.from(new Set([...(state.seen ?? []), ...fresh.map((a) => a.id)])) });
    setFresh([]);
  };

  return (
    <Dialog open={fresh.length > 0} onOpenChange={(o) => !o && close()}>
      <DialogSheetContent>
        <DialogHeader className="text-center">
          <DialogTitle className="text-xl">{fresh.length > 1 ? "Achievements unlocked!" : "Achievement unlocked!"}</DialogTitle>
          <DialogDescription>Nice work. See them all in Year in review.</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-2.5" data-testid="achievement-unlocked">
          {fresh.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
              <span className="text-3xl">{a.emoji}</span>
              <div>
                <p className="font-semibold">{a.title}</p>
                <p className="text-sm text-muted-foreground">{a.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <Button className="mt-4 h-12 w-full rounded-2xl text-base font-semibold" onClick={close} data-testid="button-achievement-ok">
          Awesome
        </Button>
      </DialogSheetContent>
    </Dialog>
  );
}

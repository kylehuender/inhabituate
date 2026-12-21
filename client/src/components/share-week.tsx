import { useState } from "react";
import { Share2 } from "lucide-react";
import { useHabits } from "@/lib/useHabits";
import { useCoach } from "@/lib/useCoach";
import { shareWeekCard, weekCardData } from "@/lib/shareCard";
import { accentHex } from "@/lib/themes";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/** Makes a picture of this week's progress and opens the share sheet (Messages, Instagram…). */
export function ShareWeekButton({ className }: { className?: string }) {
  const { habits, skippedByType, profile } = useHabits();
  const { days } = useCoach();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  if (!habits.some((h) => h.type === "daily")) return null;

  const share = async () => {
    setBusy(true);
    try {
      const card = weekCardData(habits, skippedByType, days, profile?.firstName ?? null);
      await shareWeekCard(card, accentHex(profile?.accent));
    } catch {
      toast({ title: "Couldn't make the picture", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className={cn("pressable inline-flex items-center gap-1.5 text-[13px] font-medium text-primary disabled:opacity-50", className)}
      data-testid="button-share-week"
    >
      <Share2 className="h-4 w-4" /> {busy ? "Making picture…" : "Share my week"}
    </button>
  );
}

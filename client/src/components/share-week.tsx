import { useState } from "react";
import { useHabits } from "@/lib/useHabits";
import { useCoach } from "@/lib/useCoach";
import { shareWeekCard, weekCardData } from "@/lib/shareCard";
import { accentHex } from "@/lib/themes";
import { useToast } from "@/hooks/use-toast";

/** Makes a picture of this week's progress and opens the share sheet (Messages, Instagram…). */
export function useShareWeek() {
  const { habits, skippedByType, profile } = useHabits();
  const { days } = useCoach();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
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
  return { share, busy };
}

import { useState } from "react";
import { CloudUpload, X } from "lucide-react";
import { useHabits } from "@/lib/useHabits";
import { downloadBackup } from "@/lib/files";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { parseDateKey } from "@/lib/periods";

const DAY = 86400000;

/** Nudge to save a backup: 30 days after the last one, or a week after starting if there's never been one. */
export function BackupReminder() {
  const { profile, habits } = useHabits();
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const hasHistory = habits.some((h) => h.completions.length > 0);
  if (!hasHistory) return null;

  const now = Date.now();
  if (profile.backupSnoozeUntil && new Date(profile.backupSnoozeUntil).getTime() > now) return null;
  const last = profile.lastBackupAt ? new Date(profile.lastBackupAt).getTime() : null;
  const started = profile.startedAt ? parseDateKey(profile.startedAt).getTime() : now;
  const due = last ? now - last >= 30 * DAY : now - started >= 7 * DAY;
  if (!due) return null;

  const days = last ? Math.floor((now - last) / DAY) : null;
  const snooze = async () => {
    await apiRequest("PATCH", "/api/auth/profile", { backupSnoozeUntil: new Date(now + 7 * DAY).toISOString() });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
  };

  return (
    <div className="animate-rise-in mt-4 flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-sm ring-1 ring-border/50" data-testid="banner-backup">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <CloudUpload className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Time for a backup</p>
        <p className="text-xs text-muted-foreground">
          {days ? `It's been ${days} days since your last one.` : "Your history only lives on this phone."}
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await downloadBackup().finally(() => setBusy(false));
        }}
        className="pressable shrink-0 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground"
        data-testid="button-backup-now"
      >
        Back up
      </button>
      <button type="button" onClick={snooze} className="pressable -mr-1 shrink-0 rounded-full p-1.5 text-muted-foreground" aria-label="Remind me later" data-testid="button-backup-later">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

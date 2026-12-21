import { exportBackup } from "./localApi";
import { apiRequest, queryClient } from "./queryClient";

/** Hand a file to the phone's share sheet (Save to Files, Drive…), or download it. */
export async function shareOrDownload(file: File, title: string): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return true;
    } catch (e: any) {
      if (e?.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** Save a backup file and remember when, for the backup reminder. */
export async function downloadBackup(): Promise<boolean> {
  const json = exportBackup();
  const fileName = `inhabituate-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const ok = await shareOrDownload(new File([json], fileName, { type: "application/json" }), "InHabituate backup");
  if (ok) {
    await apiRequest("PATCH", "/api/auth/profile", { lastBackupAt: new Date().toISOString(), backupSnoozeUntil: null });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
  }
  return ok;
}

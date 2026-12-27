import { useState, useEffect, useRef } from "react";
import { importBackup, resetData } from "@/lib/localApi";
import { Link } from "wouter";
import { downloadBackup, shareOrDownload } from "@/lib/files";
import { buildSpreadsheet } from "@/lib/exportSheet";
import { useHabits } from "@/lib/useHabits";
import { useYear } from "@/components/year-provider";
import { badgeSupported } from "@/lib/badge";
import { isPausedNow } from "@/lib/periods";
import { HabitIcon } from "@/components/habit-row";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { CategoryFormDialog } from "@/components/category-form-dialog";
import { ImportSheet } from "@/components/import-sheet";
import { setOnboarded } from "@/components/welcome";
import { focusAreaFor, focusSetting, rotation } from "@/lib/areas";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import { Plus, Pencil, Trash2, Download, Upload, RotateCcw, Sun, Moon, Smartphone, ChevronRight, Sheet, Trophy, ArrowUpDown, BellRing, ListPlus, Sparkles } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app-shell";
import { cn } from "@/lib/utils";
import { getAiKey, setAiKey, statsSummary } from "@/lib/aiCoach";
import { useCoach } from "@/lib/useCoach";
import { ACCENTS, APP_ICONS, applyAccent, applyAppIcon } from "@/lib/themes";
import { gradeHex } from "@/lib/gradeUtils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Category } from "@shared/schema";

export default function SettingsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  const [curveEnabled, setCurveEnabled] = useState(false);
  const [curveValue, setCurveValue] = useState(0);

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const { habits, skippedByType, notes, curve, profile, pauseHabit } = useHabits();
  const { selectedYear } = useYear();
  const pausedHabits = habits.filter((h) => isPausedNow(h));

  const setProfile = (patch: Record<string, unknown>) =>
    apiRequest("PATCH", "/api/auth/profile", patch).then(() => queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }));

  const handleBadgeChange = async (on: boolean) => {
    if (on && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      // iPhone only shows icon badges for apps allowed to send notifications.
      const result = await Notification.requestPermission().catch(() => "denied" as NotificationPermission);
      if (result !== "granted") {
        toast({
          title: "Badge needs permission",
          description: "Allow notifications for InHabituate in your phone's Settings, then try again.",
          variant: "destructive",
        });
        return;
      }
    }
    await setProfile({ badgeEnabled: on });
  };

  const handleExportSheet = async () => {
    const file = buildSpreadsheet({ habits, skippedByType, notes, year: selectedYear, curve });
    await shareOrDownload(file, `${selectedYear} habits`);
  };

  const appUrl = `${window.location.origin}${window.location.pathname}`;
  const lastBackup = profile?.lastBackupAt ? new Date(profile.lastBackupAt) : null;

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setCurveEnabled(user.curveEnabled || false);
      setCurveValue(user.curveValue || 0);
    }
  }, [user]);

  const refreshEverything = () => {
    queryClient.invalidateQueries();
  };

  const handleDownloadBackup = async () => {
    if (await downloadBackup()) toast({ title: "Backup saved" });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setConfirmRestore(await file.text());
  };

  const doRestore = () => {
    if (!confirmRestore) return;
    try {
      importBackup(confirmRestore);
      refreshEverything();
      toast({ title: "Restored", description: "Your habits and history were restored from the backup." });
    } catch (e: any) {
      toast({ title: "Couldn't restore", description: e?.message || "That file couldn't be read.", variant: "destructive" });
    }
    setConfirmRestore(null);
  };

  const doReset = () => {
    resetData();
    refreshEverything();
    setConfirmReset(false);
    toast({ title: "Started over", description: "Everything was cleared. Add habits with + or import a list." });
  };

  const { data: categories = [], isLoading: categoriesLoading } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (data: { firstName?: string; lastName?: string }) => {
      return apiRequest("PATCH", "/api/auth/profile", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Name saved" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update profile", variant: "destructive" });
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (data: { name: string; color: string; emoji?: string; description?: string }) => {
      return apiRequest("POST", "/api/categories", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      setIsCategoryDialogOpen(false);
      toast({ title: "Area added" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create category", variant: "destructive" });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { name: string; color: string; emoji?: string; description?: string } }) => {
      return apiRequest("PATCH", `/api/categories/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      setEditingCategory(null);
      toast({ title: "Area updated" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update category", variant: "destructive" });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/categories/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      setDeletingCategory(null);
      toast({ title: "Success", description: "Category deleted successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete category", variant: "destructive" });
    },
  });

  const updateCurveMutation = useMutation({
    mutationFn: async (data: { curveEnabled: boolean; curveValue: number }) => {
      return apiRequest("PATCH", "/api/auth/profile", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats/overall"] });
      
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update curve settings", variant: "destructive" });
    },
  });

  const handleCurveEnabledChange = (enabled: boolean) => {
    setCurveEnabled(enabled);
    updateCurveMutation.mutate({ curveEnabled: enabled, curveValue });
  };

  const handleCurveValueChange = (values: number[]) => {
    const value = values[0];
    setCurveValue(value);
  };

  const handleCurveValueCommit = (values: number[]) => {
    const value = values[0];
    updateCurveMutation.mutate({ curveEnabled, curveValue: value });
  };

  const getCurveLabel = (value: number): string => {
    if (value < -25) return "Very Strict";
    if (value < 0) return "Strict";
    if (value === 0) return "Normal";
    if (value <= 25) return "Loose";
    return "Very Loose";
  };

  const handleSubmitCategory = (data: { name: string; color: string }) => {
    if (editingCategory) {
      updateCategoryMutation.mutate({ id: editingCategory.id, data });
    } else {
      createCategoryMutation.mutate(data);
    }
  };

  const handleSaveProfile = () => {
    updateProfileMutation.mutate({ firstName, lastName });
  };

  const profileDirty = !!user && (firstName !== (user.firstName || "") || lastName !== (user.lastName || ""));
  const saveNameIfChanged = () => {
    if (profileDirty) handleSaveProfile();
  };

  return (
    <>
      <PageHeader title="Settings" />
      <PageBody>
        <Group title="Profile" footer="Used to greet you on the Today screen.">
          <Row label="First name">
            <input
              className="w-full bg-transparent text-right text-[15px] outline-none placeholder:text-muted-foreground/60"
              placeholder="Add"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              onBlur={saveNameIfChanged}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              enterKeyHint="done"
              data-testid="input-first-name"
            />
          </Row>
          <Row label="Last name">
            <input
              className="w-full bg-transparent text-right text-[15px] outline-none placeholder:text-muted-foreground/60"
              placeholder="Add"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              onBlur={saveNameIfChanged}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              enterKeyHint="done"
              data-testid="input-last-name"
            />
          </Row>
        </Group>

        <Group title="Appearance">
          <div className="p-1.5">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="radiogroup" data-testid="select-theme">
              {([
                { v: "light", label: "Light", icon: Sun },
                { v: "dark", label: "Dark", icon: Moon },
                { v: "system", label: "Auto", icon: Smartphone },
              ] as const).map(({ v, label, icon: Icon }) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={theme === v}
                  onClick={() => setTheme(v)}
                  className={cn(
                    "pressable flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium",
                    theme === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="border-t border-border/60 px-3.5 py-3">
            <p className="text-[15px] font-medium">Colour</p>
            <div className="mt-2 flex flex-wrap gap-2.5" role="radiogroup" data-testid="select-accent">
              {ACCENTS.map((a) => {
                const on = (profile?.accent ?? "green") === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={a.name}
                    onClick={() => {
                      applyAccent(a.id);
                      setProfile({ accent: a.id });
                    }}
                    className={cn("pressable h-9 w-9 rounded-full ring-offset-2 ring-offset-card", on && "ring-2 ring-foreground")}
                    style={{ backgroundColor: a.hex }}
                    data-testid={`accent-${a.id}`}
                  />
                );
              })}
            </div>
          </div>
          <div className="border-t border-border/60 px-3.5 py-3">
            <p className="text-[15px] font-medium">Home Screen icon</p>
            <div className="mt-2 grid grid-cols-5 gap-2" role="radiogroup" data-testid="select-icon">
              {APP_ICONS.map((i) => {
                const on = (profile?.appIcon ?? "green") === i.id;
                return (
                  <button
                    key={i.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${i.name} icon`}
                    onClick={() => {
                      applyAppIcon(i.id);
                      setProfile({ appIcon: i.id });
                    }}
                    className={cn("pressable aspect-square overflow-hidden rounded-[22%] ring-offset-2 ring-offset-card", on ? "ring-2 ring-foreground" : "ring-1 ring-border")}
                    data-testid={`icon-${i.id}`}
                  >
                    <img src={`icons/${i.id}-180.png`} alt="" className="h-full w-full" />
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              To see a new icon on your Home Screen, remove the app icon (your habits stay on the phone) and add it again from Safari's Share menu.
            </p>
          </div>
        </Group>


        <Group title="Your habits">
          <LinkRow icon={Trophy} label="Year in review" href="/review" testId="link-review" />
          <LinkRow icon={ArrowUpDown} label="Reorder habits" href="/reorder" testId="link-reorder" />
          <ActionRow icon={ListPlus} label="Import habits from a list" onClick={() => setImportOpen(true)} testId="button-import-habits" />
          <ActionRow icon={Sparkles} label="Show welcome again" onClick={() => setOnboarded(false)} testId="button-show-welcome" />
        </Group>

        {pausedHabits.length > 0 && (
          <Group title="Paused" footer="Paused habits are hidden from your lists and don't count toward grades. Their history is kept.">
            {pausedHabits.map((h) => (
              <div key={h.id} className="flex min-h-[56px] items-center gap-3 pl-3 pr-2" data-testid={`paused-${h.id}`}>
                <Link href={`/habits/${h.id}`} className="pressable flex min-w-0 flex-1 items-center gap-3">
                  <HabitIcon habit={h} size={36} />
                  <span className="truncate text-[15px]">{h.title}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => pauseHabit(h, false)}
                  className="pressable rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
                  data-testid={`button-resume-${h.id}`}
                >
                  Resume
                </button>
              </div>
            ))}
          </Group>
        )}

        <Group title="Life areas" footer="Areas group your habits by what you value. Group Today by area, and see a grade for each in Year in review.">
          {categoriesLoading ? (
            <div className="p-4"><Skeleton className="h-10 w-full" /></div>
          ) : (
            categories.map((category) => (
              <div key={category.id} className="flex min-h-[52px] items-center gap-3 pl-4 pr-1.5" data-testid={`category-item-${category.id}`}>
                {category.emoji ? (
                  <span className="w-5 shrink-0 text-center text-lg leading-none">{category.emoji}</span>
                ) : (
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                )}
                <span className="min-w-0 flex-1 py-2">
                  <span className="block truncate text-[15px]">{category.name}</span>
                  {category.description && <span className="block truncate text-xs text-muted-foreground">{category.description}</span>}
                </span>
                <button type="button" className="pressable rounded-full p-2.5 text-muted-foreground" onClick={() => setEditingCategory(category)} aria-label={`Edit ${category.name}`} data-testid={`button-edit-category-${category.id}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" className="pressable rounded-full p-2.5 text-destructive/80" onClick={() => setDeletingCategory(category)} aria-label={`Delete ${category.name}`} data-testid={`button-delete-category-${category.id}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
          <button type="button" onClick={() => setIsCategoryDialogOpen(true)} className="pressable flex min-h-[52px] w-full items-center gap-3 px-4 text-[15px] font-medium text-primary" data-testid="button-add-category">
            <Plus className="h-4 w-4" />
            Add area
          </button>
        </Group>

        <FocusAreaSettings />



        <Group
          title="Your data"
          footer={`Your habits are saved only on this phone. Download a backup now and then (to iCloud Drive, Google Drive or Files) so you can restore it on a new phone. ${
            lastBackup ? `Last backup: ${lastBackup.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}.` : "No backup yet."
          }`}
        >
          <ActionRow icon={Download} label="Download backup" onClick={handleDownloadBackup} testId="button-download-backup" />
          <ActionRow icon={Upload} label="Restore from backup" onClick={() => restoreInputRef.current?.click()} testId="button-restore-backup" />
          <ActionRow icon={RotateCcw} label="Start over" onClick={() => setConfirmReset(true)} testId="button-reset-data" destructive />
          <input ref={restoreInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleRestoreFile} data-testid="input-restore-file" />
        </Group>


        <details className="group/adv mt-6" data-testid="settings-advanced">
          <summary className="pressable flex min-h-[48px] cursor-pointer list-none items-center justify-between rounded-2xl bg-card px-4 text-[15px] font-medium shadow-sm ring-1 ring-border/50">
            <span>
              Advanced
              <span className="block text-xs font-normal text-muted-foreground">Grading, AI coach, reminders, spreadsheet export</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open/adv:rotate-90" />
          </summary>
        <Group
          title="Grading"
          footer={
            curveEnabled
              ? curveValue < 0
                ? `Grades are lowered by ${Math.abs(curveValue)}%. 80% completion shows as ${Math.round(80 * (1 + curveValue / 100))}%.`
                : curveValue > 0
                  ? `Grades are boosted by ${curveValue}%. 80% completion shows as ${Math.min(100, Math.round(80 * (1 + curveValue / 100)))}%.`
                  : "No curve applied."
              : "A curve raises or lowers every grade by a set amount."
          }
        >
          <RatingCreditRow />
          <Row label="Grade curve">
            <Switch checked={curveEnabled} onCheckedChange={handleCurveEnabledChange} data-testid="switch-curve-enabled" />
          </Row>
          {curveEnabled && (
            <div className="space-y-3 px-4 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{getCurveLabel(curveValue)}</span>
                <span className="tabular text-muted-foreground">{curveValue > 0 ? `+${curveValue}%` : `${curveValue}%`}</span>
              </div>
              <Slider
                value={[curveValue]}
                onValueChange={handleCurveValueChange}
                onValueCommit={handleCurveValueCommit}
                min={-50}
                max={50}
                step={5}
                data-testid="slider-curve-value"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Stricter</span>
                <span>Looser</span>
              </div>
            </div>
          )}
          <details className="group">
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between px-4 text-[15px]">
              Grade scale
              <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" />
            </summary>
            <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground">
              Grades count every day, week and month since you added a habit, except skipped ones, paused stretches
              and days a habit isn't due. The day, week or month in progress only counts once you've finished it, so
              it never drags your grade down early.
            </p>
            <div className="grid grid-cols-4 gap-2 px-4 pb-4">
              {SCALE.map(([g, rule]) => (
                <div key={g} className="rounded-xl bg-muted px-2 py-1.5 text-center">
                  <p className="font-bold" style={{ color: gradeHex(SCALE_PCT[g]) }}>{g}</p>
                  <p className="tabular text-[11px] text-muted-foreground">{rule}</p>
                </div>
              ))}
            </div>
          </details>
        </Group>
        <AiCoachSettings />
        <Group
          title="Reminders"
          footer={
            badgeSupported()
              ? "Shows how many of today's daily habits are left on the app's Home Screen icon."
              : "Icon badges work when InHabituate is added to your Home Screen (iPhone: iOS 16.4 or later)."
          }
        >
          <Row label="Habits left on app icon">
            <Switch checked={!!profile?.badgeEnabled} onCheckedChange={handleBadgeChange} disabled={!badgeSupported()} data-testid="switch-badge" />
          </Row>
          <details className="group" data-testid="reminder-howto">
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 text-[15px]">
              <BellRing className="h-[18px] w-[18px] text-primary" />
              <span className="flex-1">Daily reminder (iPhone Shortcuts)</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" />
            </summary>
            <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-muted-foreground">
              <p>Web apps can't send their own timed reminders, but your iPhone can open InHabituate for you:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Open the <b className="text-foreground">Shortcuts</b> app and tap <b className="text-foreground">Automation</b>.</li>
                <li>Tap <b className="text-foreground">+</b> (or New Automation), choose <b className="text-foreground">Time of Day</b>, pick a time like 8:00 PM, set it to <b className="text-foreground">Daily</b>, and choose <b className="text-foreground">Run Immediately</b>.</li>
                <li>Tap <b className="text-foreground">Next</b>, then <b className="text-foreground">New Blank Automation</b>, and add the action <b className="text-foreground">Open URL</b>.</li>
                <li>Paste <span className="break-all rounded bg-muted px-1 font-mono text-[12px] text-foreground">{appUrl}</span> and tap <b className="text-foreground">Done</b>.</li>
              </ol>
              <p>Prefer a nudge instead? Use the <b className="text-foreground">Show Notification</b> action instead of Open URL.</p>
            </div>
          </details>
        </Group>

          <Group title="Spreadsheet" footer="Daily, Weekly and Monthly tabs like your original sheet; open it in Google Sheets or Excel.">
            <ActionRow icon={Sheet} label={`Export ${selectedYear} to a spreadsheet`} onClick={handleExportSheet} testId="button-export-sheet" />
          </Group>
        </details>

        <p className="mt-8 text-center text-xs text-muted-foreground">InHabituate · Saved on this device</p>

      <ImportSheet open={importOpen} onOpenChange={setImportOpen} />
      <CategoryFormDialog
        open={isCategoryDialogOpen || !!editingCategory}
        onOpenChange={(open) => {
          if (!open) {
            setIsCategoryDialogOpen(false);
            setEditingCategory(null);
          }
        }}
        onSubmit={handleSubmitCategory}
        category={editingCategory}
        isLoading={createCategoryMutation.isPending || updateCategoryMutation.isPending}
      />

      <AlertDialog open={!!deletingCategory} onOpenChange={() => setDeletingCategory(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Category</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deletingCategory?.name}"? Habits in this category will become uncategorized.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-category">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingCategory && deleteCategoryMutation.mutate(deletingCategory.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-category"
            >
              {deleteCategoryMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmRestore} onOpenChange={(open) => !open && setConfirmRestore(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore from backup?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything currently on this phone will be replaced by what's in the backup file. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doRestore} data-testid="button-confirm-restore">Restore</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start over?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes all your habits, life areas, check-offs, ratings, notes and settings on this phone,
              leaving it empty. Only your name and colours stay. Download a backup first if you might want them
              later. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={doReset}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-reset"
            >
              Delete Everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </PageBody>
    </>
  );
}

const SCALE: [string, string][] = [
  ["A+", "≥97%"], ["A", ">93%"], ["A-", ">90%"], ["B+", ">87%"],
  ["B", ">83%"], ["B-", ">80%"], ["C+", ">77%"], ["C", ">73%"],
  ["C-", ">70%"], ["D+", ">67%"], ["D", ">63%"], ["D-", ">60%"], ["F", "<60%"],
];
const SCALE_PCT: Record<string, number> = { "A+": 97, A: 95, "A-": 92, "B+": 88, B: 85, "B-": 82, "C+": 78, C: 75, "C-": 72, "D+": 68, D: 65, "D-": 62, F: 0 };

function Group({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 first:mt-2">
      <h2 className="mb-1.5 px-4 text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50">{children}</div>
      {footer && <p className="mt-1.5 px-4 text-xs leading-relaxed text-muted-foreground">{footer}</p>}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-h-[52px] items-center justify-between gap-4 px-4">
      <span className="shrink-0 text-[15px]">{label}</span>
      {children}
    </label>
  );
}

function LinkRow({ icon: Icon, label, href, testId }: { icon: React.ElementType; label: string; href: string; testId: string }) {
  return (
    <Link href={href} data-testid={testId} className="pressable flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px]">
      <Icon className="h-[18px] w-[18px] text-primary" />
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </Link>
  );
}

function ActionRow({ icon: Icon, label, onClick, testId, destructive = false }: { icon: React.ElementType; label: string; onClick: () => void; testId: string; destructive?: boolean }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} className={cn("pressable flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px]", destructive && "text-destructive")}>
      <Icon className={cn("h-[18px] w-[18px]", !destructive && "text-primary")} />
      <span className="flex-1">{label}</span>
      {!destructive && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
    </button>
  );
}

/** Opt-in AI coach: needs the person's own Anthropic API key, kept on this phone only. */
function AiCoachSettings() {
  const { habits, skippedByType, profile } = useHabits();
  const { days } = useCoach();
  const [key, setKey] = useState(getAiKey());
  const [saved, setSaved] = useState(!!getAiKey());
  const [showSummary, setShowSummary] = useState(false);
  const enabled = !!profile?.ai?.enabled;

  const setEnabled = (on: boolean) =>
    apiRequest("PATCH", "/api/auth/profile", { ai: { ...(profile?.ai ?? {}), enabled: on } }).then(() =>
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }),
    );

  return (
    <Group
      title="AI coach (optional)"
      footer="Off by default. When on, tapping “Write this week's letter” sends a summary of your stats (habit names, percentages, streaks and your “why” notes) to Anthropic's Claude API using your own key. Nothing is sent otherwise, and the key is never included in backups."
    >
      <Row label="Weekly letters from Claude">
        <Switch checked={enabled} onCheckedChange={setEnabled} data-testid="switch-ai" />
      </Row>
      {enabled && (
        <div className="space-y-2.5 px-4 py-3">
          <p className="text-[13px] text-muted-foreground">
            Paste an API key from console.anthropic.com (API keys). Usage is billed to that account; a letter costs well under a cent.
          </p>
          <div className="flex gap-2">
            <Input
              type="password"
              autoComplete="off"
              placeholder="sk-ant-…"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setSaved(false);
              }}
              className="h-11 flex-1 rounded-xl"
              data-testid="input-ai-key"
            />
            {saved && key ? (
              <Button
                variant="secondary"
                className="h-11 rounded-xl"
                onClick={() => {
                  setAiKey("");
                  setKey("");
                  setSaved(false);
                }}
                data-testid="button-remove-ai-key"
              >
                Remove
              </Button>
            ) : (
              <Button
                className="h-11 rounded-xl"
                disabled={!key.trim()}
                onClick={() => {
                  setAiKey(key);
                  setSaved(true);
                }}
                data-testid="button-save-ai-key"
              >
                Save
              </Button>
            )}
          </div>
          {saved && key && <p className="text-[13px] font-medium text-primary">Key saved on this phone. Your letter appears on Today.</p>}
          <button type="button" className="text-[13px] font-medium text-primary" onClick={() => setShowSummary((v) => !v)} data-testid="button-show-ai-summary">
            {showSummary ? "Hide what gets sent" : "See exactly what gets sent"}
          </button>
          {showSummary && (
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-muted p-3 text-[11px] leading-relaxed" data-testid="text-ai-summary">
              {statsSummary(habits, skippedByType, days, profile?.firstName ?? null)}
            </pre>
          )}
        </div>
      )}
    </Group>
  );
}

/** Weekly focus area: rotate through areas, stick to one, or turn it off. */
/** "Showed up" ratings count as partial credit in grades. */
function RatingCreditRow() {
  const { profile, habits } = useHabits();
  const on = !!profile?.ratingCredit;
  const rated = habits.filter((h) => h.rate).length;
  const save = async (ratingCredit: boolean) => {
    queryClient.setQueryData(["/api/auth/user"], (u: any) => (u ? { ...u, ratingCredit } : u));
    await apiRequest("PATCH", "/api/auth/profile", { ratingCredit });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    queryClient.invalidateQueries({ queryKey: ["/api/stats/overall"] });
  };
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px]">Ratings count toward grades</span>
        <Switch checked={on} onCheckedChange={save} data-testid="switch-rating-credit" />
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {on
          ? "A rated habit earns partial credit for how you showed up: 1 of 7 counts as half done, 4 as three-quarters, 7 as fully done."
          : "Doing a rated habit counts as fully done. How you showed up is tracked as its own score."}
        {rated === 0 && " Turn on “Rate how it went” for a habit to use this."}
      </p>
    </div>
  );
}

function FocusAreaSettings() {
  const { profile, categories, habits } = useHabits();
  const used = rotation(categories, habits);
  if (used.length === 0) return null;
  const setting = focusSetting(profile);
  const current = focusAreaFor(profile, categories, habits);
  const save = async (focusArea: typeof setting) => {
    queryClient.setQueryData(["/api/auth/user"], (u: any) => (u ? { ...u, focusArea } : u));
    await apiRequest("PATCH", "/api/auth/profile", { focusArea });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
  };
  const value = setting.mode === "fixed" ? `fixed:${setting.categoryId}` : setting.mode;
  return (
    <Group
      title="Weekly focus area"
      footer={
        setting.mode === "rotate"
          ? `Each week puts one area in the spotlight, in turn${current ? `. This week: ${current.emoji ? current.emoji + " " : ""}${current.name}` : ""}. The coach nudges its habits and Today shows how it's going.`
          : setting.mode === "fixed"
            ? "This area stays in the spotlight until you change it."
            : "No focus area."
      }
    >
      <div className="px-4 py-3">
        <select
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            save(v.startsWith("fixed:") ? { mode: "fixed", categoryId: v.slice(6) } : { mode: v as "rotate" | "off" });
          }}
          className="h-11 w-full rounded-xl border border-input bg-background px-3 text-[15px]"
          data-testid="select-focus-area"
        >
          <option value="rotate">Rotate through my areas each week</option>
          {used.map((c) => (
            <option key={c.id} value={`fixed:${c.id}`}>
              Always {c.emoji ? c.emoji + " " : ""}
              {c.name}
            </option>
          ))}
          <option value="off">Off</option>
        </select>
      </div>
    </Group>
  );
}

import { useState, useEffect, useRef } from "react";
import { exportBackup, importBackup, resetData } from "@/lib/localApi";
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
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import { Plus, Pencil, Trash2, Download, Upload, RotateCcw, Sun, Moon, Smartphone, ChevronRight } from "lucide-react";
import { PageBody, PageHeader } from "@/components/app-shell";
import { cn } from "@/lib/utils";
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
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  const [curveEnabled, setCurveEnabled] = useState(false);
  const [curveValue, setCurveValue] = useState(0);

  const restoreInputRef = useRef<HTMLInputElement>(null);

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
    const json = exportBackup();
    const fileName = `inhabituate-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([json], fileName, { type: "application/json" });
    // On phones, the share sheet lets you save to Files / iCloud Drive / Google Drive.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "InHabituate backup" });
        return;
      } catch (e: any) {
        if (e?.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    toast({ title: "Started over", description: "Your starter habits are back and your history was cleared." });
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
    mutationFn: async (data: { name: string; color: string }) => {
      return apiRequest("POST", "/api/categories", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      setIsCategoryDialogOpen(false);
      toast({ title: "Success", description: "Category created successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create category", variant: "destructive" });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { name: string; color: string } }) => {
      return apiRequest("PATCH", `/api/categories/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      setEditingCategory(null);
      toast({ title: "Success", description: "Category updated successfully" });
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
        </Group>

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

        <Group title="Categories">
          {categoriesLoading ? (
            <div className="p-4"><Skeleton className="h-10 w-full" /></div>
          ) : (
            categories.map((category) => (
              <div key={category.id} className="flex min-h-[52px] items-center gap-3 pl-4 pr-1.5" data-testid={`category-item-${category.id}`}>
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                <span className="flex-1 truncate text-[15px]">{category.name}</span>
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
            Add category
          </button>
        </Group>

        <Group
          title="Your data"
          footer="Your habits are saved only on this phone. Download a backup now and then (to iCloud Drive, Google Drive or Files) so you can restore it on a new phone."
        >
          <ActionRow icon={Download} label="Download backup" onClick={handleDownloadBackup} testId="button-download-backup" />
          <ActionRow icon={Upload} label="Restore from backup" onClick={() => restoreInputRef.current?.click()} testId="button-restore-backup" />
          <ActionRow icon={RotateCcw} label="Start over" onClick={() => setConfirmReset(true)} testId="button-reset-data" destructive />
          <input ref={restoreInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleRestoreFile} data-testid="input-restore-file" />
        </Group>

        <p className="mt-8 text-center text-xs text-muted-foreground">InHabituate · Saved on this device</p>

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
              This deletes all your check-offs, habits and categories on this phone and puts the starter habits
              back. Download a backup first if you might want them later. This can't be undone.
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

function ActionRow({ icon: Icon, label, onClick, testId, destructive = false }: { icon: React.ElementType; label: string; onClick: () => void; testId: string; destructive?: boolean }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} className={cn("pressable flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px]", destructive && "text-destructive")}>
      <Icon className={cn("h-[18px] w-[18px]", !destructive && "text-primary")} />
      <span className="flex-1">{label}</span>
      {!destructive && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
    </button>
  );
}

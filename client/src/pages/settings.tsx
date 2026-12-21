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
import { Plus, Edit2, Trash2, Loader2, Save, Download, Upload, RotateCcw, Sun, Moon } from "lucide-react";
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
      toast({ title: "Success", description: "Profile updated successfully" });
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
      toast({ title: "Success", description: "Curve settings updated" });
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

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <h1 className="text-2xl font-semibold mb-8">Settings</h1>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg">Profile</CardTitle>
                <CardDescription>Your name is used for the greeting on the Overview</CardDescription>
              </div>
              <Button
                onClick={handleSaveProfile}
                disabled={updateProfileMutation.isPending}
                data-testid="button-save-profile"
              >
                {updateProfileMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {user ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="first-name">First Name</Label>
                    <Input
                      id="first-name"
                      placeholder="First name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      data-testid="input-first-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="last-name">Last Name</Label>
                    <Input
                      id="last-name"
                      placeholder="Last name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      data-testid="input-last-name"
                    />
                  </div>
                </div>

              </>
            ) : (
              <Skeleton className="h-48 w-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Appearance</CardTitle>
            <CardDescription>Customize how the app looks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {theme === "dark" ? (
                  <Moon className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <Sun className="h-5 w-5 text-muted-foreground" />
                )}
                <div>
                  <p className="font-medium">Theme</p>
                  <p className="text-sm text-muted-foreground">
                    {theme === "dark" ? "Dark mode" : theme === "light" ? "Light mode" : "System default"}
                  </p>
                </div>
              </div>
              <Select value={theme} onValueChange={(value: "light" | "dark" | "system") => setTheme(value)}>
                <SelectTrigger className="w-32" data-testid="select-theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Grade Curve</CardTitle>
            <CardDescription>Adjust how strictly your grades are calculated</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Enable Grade Curve</p>
                <p className="text-sm text-muted-foreground">
                  Apply a multiplier to your grade percentages
                </p>
              </div>
              <Switch
                checked={curveEnabled}
                onCheckedChange={handleCurveEnabledChange}
                data-testid="switch-curve-enabled"
              />
            </div>

            {curveEnabled && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{getCurveLabel(curveValue)}</span>
                  <span className="text-sm text-muted-foreground">
                    {curveValue > 0 ? `+${curveValue}%` : curveValue === 0 ? "0%" : `${curveValue}%`}
                  </span>
                </div>
                <Slider
                  value={[curveValue]}
                  onValueChange={handleCurveValueChange}
                  onValueCommit={handleCurveValueCommit}
                  min={-50}
                  max={50}
                  step={5}
                  className="w-full"
                  data-testid="slider-curve-value"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Strict (-50%)</span>
                  <span>Normal</span>
                  <span>Loose (+50%)</span>
                </div>
                <p className="text-xs text-muted-foreground bg-muted p-3 rounded-md">
                  {curveValue < 0 
                    ? `Your grades will be lowered by ${Math.abs(curveValue)}%. A habit with 80% completion will show as ${Math.round(80 * (1 + curveValue / 100))}%.`
                    : curveValue > 0
                    ? `Your grades will be boosted by ${curveValue}%. A habit with 80% completion will show as ${Math.min(100, Math.round(80 * (1 + curveValue / 100)))}%.`
                    : "No curve applied. Grades are calculated as-is."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg">Categories</CardTitle>
                <CardDescription>Organize your habits with custom categories</CardDescription>
              </div>
              <Button
                onClick={() => setIsCategoryDialogOpen(true)}
                data-testid="button-add-category"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Category
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {categoriesLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : categories.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                No categories yet. Create one to organize your habits.
              </p>
            ) : (
              <div className="space-y-2">
                {categories.map((category) => (
                  <div
                    key={category.id}
                    className="flex items-center gap-4 p-3 rounded-lg border group"
                    data-testid={`category-item-${category.id}`}
                  >
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="flex-1 font-medium">{category.name}</span>
                    <div className="flex items-center gap-1 md:invisible md:group-hover:visible">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditingCategory(category)}
                        data-testid={`button-edit-category-${category.id}`}
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => setDeletingCategory(category)}
                        data-testid={`button-delete-category-${category.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Your Data</CardTitle>
            <CardDescription>
              Your habits are saved only on this phone. Download a backup now and then (for example to
              iCloud Drive or Google Drive) so you don't lose your history if you change or reset your phone.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-3">
            <Button onClick={handleDownloadBackup} data-testid="button-download-backup">
              <Download className="h-4 w-4 mr-2" />
              Download Backup
            </Button>
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleRestoreFile}
              data-testid="input-restore-file"
            />
            <Button variant="outline" onClick={() => restoreInputRef.current?.click()} data-testid="button-restore-backup">
              <Upload className="h-4 w-4 mr-2" />
              Restore From Backup
            </Button>
            <Button variant="ghost" className="text-destructive" onClick={() => setConfirmReset(true)} data-testid="button-reset-data">
              <RotateCcw className="h-4 w-4 mr-2" />
              Start Over
            </Button>
          </CardContent>
        </Card>

      </div>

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
      </div>
    </div>
  );
}

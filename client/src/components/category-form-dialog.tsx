import { useForm } from "react-hook-form";
import { useEffect, useState } from "react";
import { SmilePlus } from "lucide-react";
import { EmojiPanel } from "@/components/emoji-panel";
import { cn } from "@/lib/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogSheetContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Category } from "@shared/schema";

const COLOR_OPTIONS = [
  "#ef4444", "#f97316", "#f59e0b", "#eab308", "#84cc16",
  "#22c55e", "#14b8a6", "#06b6d4", "#0ea5e9", "#3b82f6",
  "#6366f1", "#8b5cf6", "#a855f7", "#d946ef", "#ec4899",
];

const categoryFormSchema = z.object({
  name: z.string().min(1, "Name is required").max(50),
  color: z.string().min(1, "Please select a color"),
  emoji: z.string().max(16),
  description: z.string().max(200),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CategoryFormValues) => void;
  category?: Category | null;
  isLoading?: boolean;
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  onSubmit,
  category,
  isLoading = false,
}: CategoryFormDialogProps) {
  const isEditing = !!category;
  
  const [pickerOpen, setPickerOpen] = useState(false);
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: "",
      color: "",
      emoji: "",
      description: "",
    },
  });

  // Reset form when dialog opens or category changes
  useEffect(() => {
    if (open) {
      if (category) {
        form.reset({
          name: category.name,
          color: category.color,
          emoji: category.emoji ?? "",
          description: category.description ?? "",
        });
      } else {
        form.reset({
          name: "",
          color: "",
          emoji: "",
          description: "",
        });
      }
    }
  }, [open, category, form]);

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
  };

  const handleSubmit = (data: CategoryFormValues) => {
    onSubmit(data);
    if (!isLoading) {
      handleOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogSheetContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit area" : "New life area"}</DialogTitle>
          <DialogDescription>
            {isEditing ? "Update this area's details." : "An area groups habits around something you value, like Relationships or Health."}
          </DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Color</FormLabel>
                  <FormControl>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_OPTIONS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => field.onChange(color)}
                          className={`w-8 h-8 rounded-full transition-transform ${
                            field.value === color
                              ? "ring-2 ring-offset-2 ring-primary scale-110"
                              : ""
                          }`}
                          style={{ backgroundColor: color }}
                          data-testid={`button-color-${color}`}
                        />
                      ))}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Health, Productivity, Finance" 
                      {...field} 
                      data-testid="input-category-name"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex gap-2">
              <FormField
                control={form.control}
                name="emoji"
                render={({ field }) => (
                  <FormItem className="w-20">
                    <FormLabel>Emoji</FormLabel>
                    <button
                      type="button"
                      onClick={() => setPickerOpen((o) => !o)}
                      aria-expanded={pickerOpen}
                      className={cn("pressable flex h-10 w-full items-center justify-center rounded-md border bg-background text-xl", pickerOpen ? "border-primary ring-1 ring-primary" : "border-input")}
                      aria-label={field.value ? `Emoji ${field.value}, change` : "Choose emoji"}
                      data-testid="input-category-emoji"
                    >
                      {field.value || <SmilePlus className="h-5 w-5 text-muted-foreground" />}
                    </button>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>What it's about (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Live intentionally" maxLength={200} {...field} data-testid="input-category-description" />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            {pickerOpen && (
              <EmojiPanel
                onPick={(e) => {
                  form.setValue("emoji", e, { shouldDirty: true });
                  setPickerOpen(false);
                }}
                onClear={
                  form.watch("emoji")
                    ? () => {
                        form.setValue("emoji", "", { shouldDirty: true });
                        setPickerOpen(false);
                      }
                    : undefined
                }
                clearLabel="Use a colour dot instead"
                testId="category-emoji-panel"
              />
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                data-testid="button-cancel-category"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading} data-testid="button-save-category">
                {isLoading ? "Saving..." : isEditing ? "Save" : "Add area"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogSheetContent>
    </Dialog>
  );
}

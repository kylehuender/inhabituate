import { useForm } from "react-hook-form";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";
import { BarChart3, Shuffle, SmilePlus, Sparkles, Trash2 } from "lucide-react";
import { HABIT_SUGGESTIONS, categoryIdFor, shuffle, unusedSuggestions } from "@/lib/habitSuggestions";
import { cn } from "@/lib/utils";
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Link } from "wouter";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Habit, Category, HabitWithCompletions } from "@shared/schema";

const habitFormSchema = z.object({
  title: z.string().min(1, "Title is required").max(100),
  emoji: z.string().min(1, "Please select an emoji"),
  type: z.enum(["daily", "weekly", "monthly"]),
  categoryId: z.string().nullable(),
});

type HabitFormValues = z.infer<typeof habitFormSchema>;

interface HabitFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: HabitFormValues) => void;
  categories: Category[];
  habit?: Habit | null;
  defaultType?: "daily" | "weekly" | "monthly";
  isLoading?: boolean;
  /** When editing: offer a Delete button (asks to confirm with a second tap). */
  onDelete?: () => void;
  /** When editing: link to the habit's stats page. */
  detailsHref?: string;
}

export function HabitFormDialog({
  open,
  onOpenChange,
  onSubmit,
  categories,
  habit,
  defaultType = "daily",
  isLoading = false,
  onDelete,
  detailsHref,
}: HabitFormDialogProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isEditing = !!habit;
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const { data: habits = [] } = useQuery<HabitWithCompletions[]>({ queryKey: ["/api/habits"] });
  const [shuffled, setShuffled] = useState(() => shuffle(HABIT_SUGGESTIONS));
  
  const form = useForm<HabitFormValues>({
    resolver: zodResolver(habitFormSchema),
    defaultValues: {
      title: "",
      emoji: "",
      type: defaultType,
      categoryId: null,
    },
  });

  // Reset form when dialog opens or habit changes
  useEffect(() => {
    if (open) {
      setConfirmingDelete(false);
      if (!habit) setShuffled(shuffle(HABIT_SUGGESTIONS));
      if (habit) {
        form.reset({
          title: habit.title,
          emoji: habit.emoji,
          type: habit.type,
          categoryId: habit.categoryId,
        });
      } else {
        form.reset({
          title: "",
          emoji: "",
          type: defaultType,
          categoryId: null,
        });
      }
    }
  }, [open, habit, form, defaultType]);

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
  };

  const handleSubmit = (data: HabitFormValues) => {
    onSubmit(data);
    if (!isLoading) {
      handleOpenChange(false);
    }
  };

  const watchedType = form.watch("type");
  const watchedTitle = form.watch("title");
  const ideas = useMemo(
    () => unusedSuggestions(shuffled, habits).filter((s) => s.type === watchedType).slice(0, 10),
    [shuffled, habits, watchedType],
  );

  const SUGGESTED = ["💪", "🏃", "🧘", "📚", "💧", "🥗", "😴", "✍️", "🙏", "💰", "🎨", "📵"];
  const FREQUENCIES = [
    { value: "daily", label: "Daily", hint: "Every day" },
    { value: "weekly", label: "Weekly", hint: "Once a week" },
    { value: "monthly", label: "Monthly", hint: "Once a month" },
  ] as const;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogSheetContent>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl">{isEditing ? "Edit habit" : "New habit"}</DialogTitle>
          <DialogDescription className="sr-only">
            Choose an emoji, give it a name, and pick how often you'll do it.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="mt-4 space-y-5">
            <div className="flex items-start gap-3">
              <FormField
                control={form.control}
                name="emoji"
                render={({ field }) => (
                  <FormItem className="space-y-0">
                    <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="pressable flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-3xl ring-1 ring-border"
                          aria-label="Choose emoji"
                          data-testid="button-emoji-picker"
                        >
                          {field.value || <SmilePlus className="h-6 w-6 text-muted-foreground" />}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto border-0 p-0 shadow-xl" align="start" collisionPadding={8}>
                        <Picker
                          data={data}
                          onEmojiSelect={(emoji: { native: string }) => {
                            field.onChange(emoji.native);
                            setEmojiPickerOpen(false);
                          }}
                          theme="auto"
                          previewPosition="none"
                          skinTonePosition="none"
                          perLine={8}
                        />
                      </PopoverContent>
                    </Popover>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem className="flex-1 space-y-1">
                    <FormControl>
                      <Input
                        placeholder="e.g. Read 20 pages"
                        className="h-14 rounded-2xl text-base"
                        autoComplete="off"
                        {...field}
                        data-testid="input-habit-title"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {!isEditing && ideas.length > 0 && (
              <div data-testid="habit-ideas">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5" /> Ideas for {watchedType} habits
                  </span>
                  <button
                    type="button"
                    onClick={() => setShuffled(shuffle(HABIT_SUGGESTIONS))}
                    className="pressable inline-flex items-center gap-1 text-[13px] font-medium text-primary"
                    aria-label="Show other ideas"
                  >
                    <Shuffle className="h-3.5 w-3.5" /> Shuffle
                  </button>
                </div>
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {ideas.map((idea) => {
                    const selected = watchedTitle === idea.title;
                    return (
                      <button
                        key={idea.title}
                        type="button"
                        onClick={() => {
                          form.setValue("title", idea.title, { shouldValidate: true });
                          form.setValue("emoji", idea.emoji, { shouldValidate: true });
                          const cat = categoryIdFor(idea, categories);
                          if (cat) form.setValue("categoryId", cat);
                        }}
                        className={cn(
                          "pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1",
                          selected ? "bg-primary/15 ring-2 ring-primary" : "bg-card ring-border",
                        )}
                        data-testid="button-idea"
                      >
                        <span>{idea.emoji}</span>
                        {idea.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <FormField
              control={form.control}
              name="emoji"
              render={({ field, fieldState }) => (
                <div>
                  <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
                    {SUGGESTED.map((e) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => field.onChange(e)}
                        className={cn(
                          "pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl",
                          field.value === e ? "bg-primary/15 ring-2 ring-primary" : "bg-muted",
                        )}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                  {fieldState.error && <p className="mt-1 text-sm font-medium text-destructive">{fieldState.error.message}</p>}
                </div>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[13px] text-muted-foreground">How often</FormLabel>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" data-testid="select-habit-type">
                    {FREQUENCIES.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        role="radio"
                        aria-checked={field.value === f.value}
                        onClick={() => field.onChange(f.value)}
                        data-testid={`option-${f.value}`}
                        className={cn(
                          "pressable rounded-2xl px-2 py-2.5 text-center ring-1",
                          field.value === f.value ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border",
                        )}
                      >
                        <span className="block text-sm font-semibold">{f.label}</span>
                        <span className={cn("block text-[11px]", field.value === f.value ? "text-primary-foreground/80" : "text-muted-foreground")}>{f.hint}</span>
                      </button>
                    ))}
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-[13px] text-muted-foreground">Category</FormLabel>
                    <Link href="/settings" className="text-[13px] font-medium text-primary" onClick={() => onOpenChange(false)} data-testid="link-settings-categories">
                      Manage
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-2" data-testid="select-habit-category">
                    {[{ id: null as string | null, name: "None", color: "" }, ...categories].map((c) => {
                      const selected = field.value === c.id;
                      return (
                        <button
                          key={c.id ?? "none"}
                          type="button"
                          onClick={() => field.onChange(c.id)}
                          className={cn("pressable inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1", selected ? "ring-2" : "ring-border")}
                          style={selected ? { backgroundColor: c.color ? `${c.color}22` : "hsl(var(--muted))", boxShadow: `0 0 0 2px ${c.color || "hsl(var(--foreground) / .5)"}` } : undefined}
                        >
                          {c.color && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />}
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </FormItem>
              )}
            />

            <Button type="submit" disabled={isLoading} className="h-12 w-full rounded-2xl text-base font-semibold" data-testid="button-save-habit">
              {isLoading ? "Saving…" : isEditing ? "Save changes" : "Add habit"}
            </Button>

            {isEditing && (onDelete || detailsHref) && (
              <div className="flex items-center justify-between gap-3">
                {detailsHref ? (
                  <Link
                    href={detailsHref}
                    onClick={() => onOpenChange(false)}
                    className="pressable inline-flex items-center gap-1.5 text-sm font-medium text-primary"
                    data-testid="link-habit-stats"
                  >
                    <BarChart3 className="h-4 w-4" /> Stats &amp; history
                  </Link>
                ) : (
                  <span />
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => (confirmingDelete ? onDelete() : setConfirmingDelete(true))}
                    className={cn(
                      "pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-destructive",
                      confirmingDelete && "bg-destructive text-destructive-foreground",
                    )}
                    data-testid="button-delete-habit-sheet"
                  >
                    <Trash2 className="h-4 w-4" />
                    {confirmingDelete ? "Tap again to delete" : "Delete"}
                  </button>
                )}
              </div>
            )}
          </form>
        </Form>
      </DialogSheetContent>
    </Dialog>
  );
}

import { useForm } from "react-hook-form";
import { useEffect, useMemo, useState } from "react";
import { TIMES_OF_DAY } from "@/lib/routines";
import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EmojiPanel } from "@/components/emoji-panel";
import { BarChart3, ChevronDown, Pause, Play, Shuffle, SmilePlus, Sparkles, Trash2 } from "lucide-react";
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
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Habit, Category, HabitType, HabitWithCompletions } from "@shared/schema";

const habitFormSchema = z.object({
  title: z.string().min(1, "Title is required").max(100),
  emoji: z.string(),
  type: z.enum(["daily", "weekly", "monthly", "quarterly"]),
  categoryId: z.string().nullable(),
  days: z.array(z.number()).min(1, "Pick at least one day"),
  timesPerWeek: z.number().min(1).max(7),
  why: z.string().max(200),
  description: z.string().max(300),
  timeOfDay: z.string(),
  useAmount: z.boolean(),
  amountTarget: z.number().min(2).max(10000),
  amountUnit: z.string().max(20),
  after: z.string(),
  writeIn: z.boolean(),
  prompt: z.string().max(200),
  dayOne: z.boolean(),
  situational: z.boolean(),
  bonus: z.boolean(),
  rate: z.boolean(),
});

type HabitFormValues = z.infer<typeof habitFormSchema>;
type HabitSubmit = Pick<HabitFormValues, "title" | "emoji" | "type" | "categoryId"> & {
  days: number[] | null;
  timesPerWeek: number | null;
  why: string | null;
  description: string | null;
  timeOfDay: string | null;
  amount: { target: number; unit: string } | null;
  after: string | null;
  prompt: string | null;
  dayOne: boolean;
  situational: boolean;
  bonus: boolean;
  rate?: boolean;
};
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
/** Used when no emoji is picked. */
const DEFAULT_EMOJI = "✅";
const EXTRA_DEFAULTS = {
  timeOfDay: "",
  useAmount: false,
  amountTarget: 8,
  amountUnit: "glasses",
  after: "",
  writeIn: false,
  prompt: "",
  dayOne: false,
  situational: false,
  bonus: false,
  rate: false,
};
const UNIT_PRESETS = [
  { unit: "glasses", target: 8 },
  { unit: "min", target: 20 },
  { unit: "pages", target: 10 },
  { unit: "steps", target: 8000 },
  { unit: "reps", target: 50 },
];
const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface HabitFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: HabitSubmit) => void;
  categories: Category[];
  habit?: Habit | null;
  defaultType?: HabitType;
  isLoading?: boolean;
  /** When editing: offer a Delete button (asks to confirm with a second tap). */
  onDelete?: () => void;
  /** When editing: link to the habit's stats page. */
  detailsHref?: string;
  /** When editing: pause or resume the habit. */
  onPauseToggle?: () => void;
  paused?: boolean;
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
  onPauseToggle,
  paused = false,
}: HabitFormDialogProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isEditing = !!habit;
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const { data: habits = [] } = useQuery<HabitWithCompletions[]>({ queryKey: ["/api/habits"] });
  const [shuffled, setShuffled] = useState(() => shuffle(HABIT_SUGGESTIONS));
  const [more, setMore] = useState(false);
  
  const form = useForm<HabitFormValues>({
    resolver: zodResolver(habitFormSchema),
    defaultValues: {
      title: "",
      emoji: "",
      type: defaultType,
      categoryId: null,
      days: ALL_DAYS,
      timesPerWeek: 1,
      why: "",
      description: "",
      ...EXTRA_DEFAULTS,
    },
  });

  // Reset form when dialog opens or habit changes
  useEffect(() => {
    if (open) {
      setConfirmingDelete(false);
      setMore(false);
      if (!habit) setShuffled(shuffle(HABIT_SUGGESTIONS));
      if (habit) {
        form.reset({
          title: habit.title,
          emoji: habit.emoji,
          type: habit.type,
          categoryId: habit.categoryId,
          days: habit.days?.length ? habit.days : ALL_DAYS,
          timesPerWeek: habit.timesPerWeek || 1,
          why: habit.why ?? "",
          description: habit.description ?? "",
          timeOfDay: habit.timeOfDay ?? "",
          useAmount: !!habit.amount,
          amountTarget: habit.amount?.target ?? 8,
          amountUnit: habit.amount?.unit ?? "glasses",
          after: habit.after ?? "",
          writeIn: !!habit.prompt,
          prompt: habit.prompt ?? "",
          dayOne: !!habit.dayOne,
          situational: !!habit.situational,
          bonus: !!habit.bonus,
          rate: !!habit.rate,
        });
      } else {
        form.reset({
          title: "",
          emoji: "",
          type: defaultType,
          categoryId: null,
          days: ALL_DAYS,
          timesPerWeek: 1,
          why: "",
          description: "",
          ...EXTRA_DEFAULTS,
        });
      }
    }
  }, [open, habit, form, defaultType]);

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
  };

  const handleSubmit = (data: HabitFormValues) => {
    onSubmit({
      title: data.title,
      emoji: data.emoji || DEFAULT_EMOJI,
      type: data.type,
      categoryId: data.categoryId,
      days: data.type === "daily" && data.days.length < 7 ? [...data.days].sort() : null,
      timesPerWeek: data.type === "weekly" && !data.useAmount && data.timesPerWeek > 1 ? data.timesPerWeek : null,
      why: data.why.trim() || null,
      description: data.description.trim() || null,
      timeOfDay: data.type === "daily" && data.timeOfDay ? data.timeOfDay : null,
      amount: data.useAmount && data.amountUnit.trim() ? { target: data.amountTarget, unit: data.amountUnit.trim() } : null,
      after: data.type === "daily" && data.after ? data.after : null,
      prompt: data.writeIn ? data.prompt.trim() || data.title.trim() : null,
      dayOne: data.dayOne,
      situational: data.situational,
      bonus: data.bonus,
      rate: data.rate,
    });
    if (!isLoading) {
      handleOpenChange(false);
    }
  };

  const watchedType = form.watch("type");
  const watchedTitle = form.watch("title");
  // Switching frequency hides past check-offs (they're stored per day, week or month).
  const pastChecks = habit ? habits.find((h) => h.id === habit.id)?.completions.length ?? 0 : 0;
  const typeChangeWarning = isEditing && habit && watchedType !== habit.type && pastChecks > 0;
  const ideas = useMemo(
    () => unusedSuggestions(shuffled, habits).filter((s) => s.type === watchedType).slice(0, 10),
    [shuffled, habits, watchedType],
  );

  const w = form.watch();
  const optionSummary = [
    w.type === "daily" && w.days.length < 7 ? (w.days.join() === "1,2,3,4,5" ? "Weekdays" : `${w.days.length} days a week`) : "",
    w.type === "daily" && w.timeOfDay ? TIMES_OF_DAY.find((t) => t.id === w.timeOfDay)?.label ?? "" : "",
    w.type === "daily" && w.after ? "Stacked" : "",
    w.type === "weekly" && !w.useAmount && w.timesPerWeek > 1 ? `${w.timesPerWeek}× a week` : "",
    w.useAmount ? `${w.amountTarget} ${w.amountUnit}` : "",
    w.rate ? "Rated 1–7" : "",
    w.writeIn ? "Write-in" : "",
    w.dayOne ? "Day One" : "",
    w.situational ? "When it comes up" : "",
    w.bonus ? "Bonus" : "",
    w.why.trim() ? "Why" : "",
  ].filter(Boolean);

  const FREQUENCIES = [
    { value: "daily", label: "Daily", hint: "Every day" },
    { value: "weekly", label: "Weekly", hint: "Once a week" },
    { value: "monthly", label: "Monthly", hint: "Once a month" },
    { value: "quarterly", label: "Quarterly", hint: "Every 3 months" },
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
                    <button
                      type="button"
                      onClick={() => setEmojiPickerOpen((o) => !o)}
                      aria-expanded={emojiPickerOpen}
                      className={cn("pressable flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-3xl ring-1", emojiPickerOpen ? "ring-2 ring-primary" : "ring-border")}
                      aria-label="Choose emoji"
                      data-testid="button-emoji-picker"
                    >
                      {field.value || <SmilePlus className="h-6 w-6 text-muted-foreground" />}
                    </button>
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

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="-mt-2 space-y-1">
                  <FormControl>
                    <Textarea
                      placeholder="Description (optional): what you're judging yourself on, e.g. Did I act in line with my values today?"
                      rows={2}
                      maxLength={300}
                      className="min-h-0 resize-none rounded-2xl text-[15px]"
                      {...field}
                      data-testid="input-habit-description"
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {emojiPickerOpen && (
              <EmojiPanel
                onPick={(e) => {
                  form.setValue("emoji", e, { shouldDirty: true });
                  setEmojiPickerOpen(false);
                }}
              />
            )}

            {!isEditing && ideas.length > 0 && !watchedTitle.trim() && (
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
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[13px] text-muted-foreground">How often</FormLabel>
                  <div className="grid grid-cols-4 gap-1.5" role="radiogroup" data-testid="select-habit-type">
                    {FREQUENCIES.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        role="radio"
                        aria-checked={field.value === f.value}
                        onClick={() => field.onChange(f.value)}
                        data-testid={`option-${f.value}`}
                        className={cn(
                          "pressable rounded-2xl px-1 py-2.5 text-center ring-1",
                          field.value === f.value ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border",
                        )}
                      >
                        <span className="block text-[13px] font-semibold">{f.label}</span>
                        <span className={cn("block text-[10px] leading-tight", field.value === f.value ? "text-primary-foreground/80" : "text-muted-foreground")}>{f.hint}</span>
                      </button>
                    ))}
                  </div>
                </FormItem>
              )}
            />

            {typeChangeWarning && (
              <p className="-mt-2 rounded-xl bg-amber-500/10 px-3 py-2.5 text-[13px] leading-snug text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-300" data-testid="text-type-warning">
                This habit has {pastChecks} past check-off{pastChecks === 1 ? "" : "s"}. Switching to {watchedType} hides them and starts its
                history fresh. To keep them, add a new {watchedType} habit instead.
              </p>
            )}




            <FormField
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-[13px] text-muted-foreground">Area</FormLabel>
                    <Link href="/settings" className="text-[13px] font-medium text-primary" onClick={() => onOpenChange(false)} data-testid="link-settings-categories">
                      Manage
                    </Link>
                  </div>
                  <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-0.5" data-testid="select-habit-category">
                    {[{ id: null as string | null, name: "None", color: "" }, ...categories].map((c) => {
                      const selected = field.value === c.id;
                      return (
                        <button
                          key={c.id ?? "none"}
                          type="button"
                          onClick={() => field.onChange(c.id)}
                          className={cn("pressable inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium ring-1", selected ? "ring-2" : "ring-border")}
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

            <div>
              <button
                type="button"
                onClick={() => setMore((v) => !v)}
                aria-expanded={more}
                className="pressable flex w-full items-center justify-between rounded-2xl bg-muted/60 px-4 py-3 text-left ring-1 ring-border"
                data-testid="button-more-options"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">More options</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground" data-testid="text-options-summary">
                    {optionSummary.length ? optionSummary.join(" · ") : "Days, routine, amount, rating, journaling, bonus…"}
                  </span>
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", more && "rotate-180")} />
              </button>
            </div>

            {more && (
              <div className="space-y-5" data-testid="more-options">
            {watchedType === "daily" && (
              <FormField
                control={form.control}
                name="days"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel className="text-[13px] text-muted-foreground">On these days</FormLabel>
                      <button
                        type="button"
                        className="text-[13px] font-medium text-primary"
                        onClick={() => field.onChange(field.value.length === 7 ? [1, 2, 3, 4, 5] : ALL_DAYS)}
                      >
                        {field.value.length === 7 ? "Weekdays only" : "Every day"}
                      </button>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5" data-testid="select-habit-days">
                      {ALL_DAYS.map((d) => {
                        const on = field.value.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            aria-label={DAY_NAMES[d - 1]}
                            onClick={() => field.onChange(on ? field.value.filter((x) => x !== d) : [...field.value, d].sort())}
                            className={cn(
                              "pressable flex h-10 items-center justify-center rounded-xl text-sm font-semibold ring-1",
                              on ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border",
                            )}
                            data-testid={`day-${d}`}
                          >
                            {DAY_LETTERS[d - 1]}
                          </button>
                        );
                      })}
                    </div>
                    {fieldState.error && <p className="text-sm font-medium text-destructive">{fieldState.error.message}</p>}
                  </FormItem>
                )}
              />
            )}

            {watchedType === "daily" && (
              <>
                <FormField
                  control={form.control}
                  name="timeOfDay"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[13px] text-muted-foreground">Routine</FormLabel>
                      <div className="grid grid-cols-4 gap-1.5" data-testid="select-time-of-day">
                        {[{ id: "", label: "Anytime", emoji: "🕒" }, ...TIMES_OF_DAY].map((t) => (
                          <button
                            key={t.id || "any"}
                            type="button"
                            aria-pressed={field.value === t.id}
                            onClick={() => field.onChange(t.id)}
                            className={cn(
                              "pressable flex h-14 flex-col items-center justify-center rounded-xl text-[12px] font-semibold ring-1",
                              field.value === t.id ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border",
                            )}
                            data-testid={`time-${t.id || "anytime"}`}
                          >
                            <span className="text-base leading-none">{t.emoji}</span>
                            <span className="mt-1">{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="after"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[13px] text-muted-foreground">Stack it after another habit (optional)</FormLabel>
                      <select
                        value={field.value}
                        onChange={(e) => field.onChange(e.target.value)}
                        className="h-12 w-full rounded-2xl border border-input bg-background px-3 text-base"
                        data-testid="select-after"
                      >
                        <option value="">No, on its own</option>
                        {habits
                          .filter((h) => h.type === "daily" && (!habit || (h.id !== habit.id && h.after !== habit.id)))
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              After {h.emoji} {h.title}
                            </option>
                          ))}
                      </select>
                      <FormDescription className="text-xs">When you finish that habit, the app offers this one next.</FormDescription>
                    </FormItem>
                  )}
                />

              </>
            )}

            {watchedType === "weekly" && !form.watch("useAmount") && (
              <FormField
                control={form.control}
                name="timesPerWeek"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[13px] text-muted-foreground">How many days a week</FormLabel>
                    <div className="flex items-center justify-between rounded-2xl bg-card px-3 py-2 ring-1 ring-border">
                      <button
                        type="button"
                        onClick={() => field.onChange(Math.max(1, field.value - 1))}
                        disabled={field.value <= 1}
                        className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-muted text-lg font-semibold disabled:opacity-40"
                        aria-label="Fewer"
                      >
                        −
                      </button>
                      <span className="text-[15px] font-semibold" data-testid="text-times-per-week">
                        {field.value === 1 ? "Once a week" : `${field.value} times a week`}
                      </span>
                      <button
                        type="button"
                        onClick={() => field.onChange(Math.min(7, field.value + 1))}
                        disabled={field.value >= 7}
                        className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-muted text-lg font-semibold disabled:opacity-40"
                        aria-label="More"
                        data-testid="button-times-more"
                      >
                        +
                      </button>
                    </div>
                    {field.value > 1 && (
                      <p className="text-xs text-muted-foreground">Check it off on {field.value} different days to complete the week.</p>
                    )}
                  </FormItem>
                )}
              />
            )}

              <div className="rounded-2xl bg-card p-3 ring-1 ring-border">
                <FormField
                  control={form.control}
                  name="useAmount"
                  render={({ field }) => (
                    <label className="flex items-center justify-between gap-3">
                      <span>
                        <span className="block text-[15px] font-medium">Track an amount</span>
                        <span className="block text-xs text-muted-foreground">
                        {watchedType === "daily"
                          ? "Like 8 glasses of water or 20 minutes (with a timer)"
                          : `Like 2 times a ${watchedType === "weekly" ? "week" : watchedType === "monthly" ? "month" : "quarter"}, counted however often you do it`}
                      </span>
                      </span>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-amount" />
                    </label>
                  )}
                />
                {form.watch("useAmount") && (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex gap-2">
                      <FormField
                        control={form.control}
                        name="amountTarget"
                        render={({ field }) => (
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={2}
                            max={10000}
                            className="h-11 w-28 rounded-xl text-base"
                            value={field.value}
                            onChange={(e) => field.onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                            data-testid="input-amount-target"
                          />
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="amountUnit"
                        render={({ field }) => (
                          <Input className="h-11 flex-1 rounded-xl text-base" placeholder="glasses" maxLength={20} {...field} data-testid="input-amount-unit" />
                        )}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(watchedType === "daily" ? UNIT_PRESETS : [{ unit: "times", target: 2 }, { unit: "times", target: 3 }, { unit: "min", target: 60 }]).map((u) => (
                        <button
                          key={`${u.target}${u.unit}`}
                          type="button"
                          onClick={() => {
                            form.setValue("amountUnit", u.unit);
                            form.setValue("amountTarget", u.target);
                          }}
                          className="pressable rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
                        >
                          {u.target} {u.unit}
                        </button>
                      ))}
                    </div>
                    {form.formState.errors.amountTarget && <p className="text-sm text-destructive">Pick a goal between 2 and 10,000.</p>}
                  </div>
                )}
              </div>

            <div className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-border" data-testid="habit-extras">
              <FormField
                control={form.control}
                name="rate"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3">
                    <span>
                      <span className="block text-[15px] font-medium">Rate how it went</span>
                      <span className="block text-xs text-muted-foreground">After checking it off, rate how you showed up from 1 to 7. Good for habits with no clear yes or no.</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-rate" />
                  </label>
                )}
              />
              <FormField
                control={form.control}
                name="writeIn"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span>
                      <span className="block text-[15px] font-medium">Write something when done</span>
                      <span className="block text-xs text-muted-foreground">Answer a question as you check it off, e.g. "What did I learn?"</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-write-in" />
                  </label>
                )}
              />
              {form.watch("writeIn") && (
                <FormField
                  control={form.control}
                  name="prompt"
                  render={({ field }) => (
                    <Input className="h-11 rounded-xl text-base" placeholder="The question (optional)" maxLength={200} {...field} data-testid="input-prompt" />
                  )}
                />
              )}
              <FormField
                control={form.control}
                name="dayOne"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span>
                      <span className="block text-[15px] font-medium">Open Day One</span>
                      <span className="block text-xs text-muted-foreground">Start a Day One journal entry when you check it off</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-day-one" />
                  </label>
                )}
              />
              <FormField
                control={form.control}
                name="situational"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span>
                      <span className="block text-[15px] font-medium">Only when it comes up</span>
                      <span className="block text-xs text-muted-foreground">Like owning a mistake. Shows "if it comes up" on Today, as a reminder that skipping is expected.</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-situational" />
                  </label>
                )}
              />
              <FormField
                control={form.control}
                name="bonus"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span>
                      <span className="block text-[15px] font-medium">Bonus habit</span>
                      <span className="block text-xs text-muted-foreground">Earns credit, but never lowers your grade. Core habits decide the grade.</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-bonus" />
                  </label>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="why"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[13px] text-muted-foreground">Why it matters (optional)</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g. So I have energy for my kids"
                      className="h-12 rounded-2xl text-base"
                      autoComplete="off"
                      maxLength={200}
                      {...field}
                      data-testid="input-habit-why"
                    />
                  </FormControl>
                  <FormDescription className="text-xs">The coach reminds you of this when the habit slips.</FormDescription>
                </FormItem>
              )}
            />
              </div>
            )}

            <Button type="submit" disabled={isLoading} className="h-12 w-full rounded-2xl text-base font-semibold" data-testid="button-save-habit">
              {isLoading ? "Saving…" : isEditing ? "Save changes" : "Add habit"}
            </Button>

            {isEditing && (onDelete || detailsHref || onPauseToggle) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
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
                {onPauseToggle && (
                  <button
                    type="button"
                    onClick={onPauseToggle}
                    className="pressable inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground"
                    data-testid="button-pause-sheet"
                  >
                    {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    {paused ? "Resume" : "Pause"}
                  </button>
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

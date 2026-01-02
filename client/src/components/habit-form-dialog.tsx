import { useForm } from "react-hook-form";
import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";
import {
  Dialog,
  DialogContent,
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
import type { Habit, Category } from "@shared/schema";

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
}

export function HabitFormDialog({
  open,
  onOpenChange,
  onSubmit,
  categories,
  habit,
  defaultType = "daily",
  isLoading = false,
}: HabitFormDialogProps) {
  const isEditing = !!habit;
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Habit" : "Create New Habit"}</DialogTitle>
          <DialogDescription>
            {isEditing ? "Update your habit details below." : "Add a new habit to track. Choose an emoji, give it a name, and select how often you want to track it."}
          </DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="emoji"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Emoji</FormLabel>
                  <FormControl>
                    <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          type="button"
                          className="w-full justify-start text-left font-normal"
                          data-testid="button-emoji-picker"
                        >
                          {field.value ? (
                            <span className="text-2xl mr-2">{field.value}</span>
                          ) : (
                            <span className="text-muted-foreground">Select an emoji</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Picker
                          data={data}
                          onEmojiSelect={(emoji: { native: string }) => {
                            field.onChange(emoji.native);
                            setEmojiPickerOpen(false);
                          }}
                          theme="auto"
                          previewPosition="none"
                          skinTonePosition="none"
                        />
                      </PopoverContent>
                    </Popover>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Exercise for 30 minutes" 
                      {...field} 
                      data-testid="input-habit-title"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Frequency</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-habit-type">
                        <SelectValue placeholder="Select frequency" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="daily" data-testid="option-daily">Daily</SelectItem>
                      <SelectItem value="weekly" data-testid="option-weekly">Weekly</SelectItem>
                      <SelectItem value="monthly" data-testid="option-monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category (Optional)</FormLabel>
                  <Select 
                    onValueChange={(value) => field.onChange(value === "none" ? null : value)} 
                    value={field.value ?? "none"}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-habit-category">
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none" data-testid="option-no-category">No category</SelectItem>
                      {categories.map((category) => (
                        <SelectItem 
                          key={category.id} 
                          value={category.id}
                          data-testid={`option-category-${category.id}`}
                        >
                          <div className="flex items-center gap-2">
                            <div 
                              className="w-3 h-3 rounded-full" 
                              style={{ backgroundColor: category.color }}
                            />
                            {category.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Categories are configured in{" "}
                    <Link 
                      href="/settings" 
                      className="text-primary underline underline-offset-2 hover:text-primary/80"
                      onClick={() => onOpenChange(false)}
                      data-testid="link-settings-categories"
                    >
                      application settings
                    </Link>
                    .
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                data-testid="button-cancel-habit"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading} data-testid="button-save-habit">
                {isLoading ? "Saving..." : isEditing ? "Update Habit" : "Create Habit"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

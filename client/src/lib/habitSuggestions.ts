import type { Category, Habit, HabitType } from "@shared/schema";

export interface HabitSuggestion {
  title: string;
  emoji: string;
  type: HabitType;
  /** Name of the starter category it fits, if the user still has one by that name. */
  category: "Health" | "Mind" | "Growth" | "Relationships" | "Finance";
}

/** The quick-add ideas from the original app, each with a starter category. */
export const HABIT_SUGGESTIONS: HabitSuggestion[] = [
  // Daily: health and wellness
  { title: "Drink 8 glasses of water", emoji: "💧", type: "daily", category: "Health" },
  { title: "Exercise for 30 minutes", emoji: "🏃", type: "daily", category: "Health" },
  { title: "Take a morning walk", emoji: "🚶", type: "daily", category: "Health" },
  { title: "Do 10 pushups", emoji: "💪", type: "daily", category: "Health" },
  { title: "Stretch for 10 minutes", emoji: "🤸", type: "daily", category: "Health" },
  { title: "Get 8 hours of sleep", emoji: "😴", type: "daily", category: "Health" },
  { title: "Take vitamins", emoji: "💊", type: "daily", category: "Health" },
  { title: "Eat a healthy breakfast", emoji: "🥣", type: "daily", category: "Health" },
  { title: "No junk food", emoji: "🚫", type: "daily", category: "Health" },
  { title: "Floss teeth", emoji: "🦷", type: "daily", category: "Health" },
  { title: "Spend time outdoors", emoji: "🌳", type: "daily", category: "Health" },
  { title: "Cook a meal", emoji: "🍳", type: "daily", category: "Health" },
  // Daily: mindfulness
  { title: "Meditate for 10 minutes", emoji: "🧘", type: "daily", category: "Mind" },
  { title: "Write in journal", emoji: "📝", type: "daily", category: "Mind" },
  { title: "Practice gratitude", emoji: "🙏", type: "daily", category: "Mind" },
  { title: "Practice deep breathing", emoji: "🌬️", type: "daily", category: "Mind" },
  { title: "Positive affirmations", emoji: "✨", type: "daily", category: "Mind" },
  { title: "No complaining", emoji: "🤐", type: "daily", category: "Mind" },
  { title: "No social media", emoji: "📵", type: "daily", category: "Mind" },
  { title: "Limit screen time", emoji: "📱", type: "daily", category: "Mind" },
  { title: "No TV", emoji: "📺", type: "daily", category: "Mind" },
  { title: "Take breaks", emoji: "☕", type: "daily", category: "Mind" },
  // Daily: growth and productivity
  { title: "Read for 20 minutes", emoji: "📖", type: "daily", category: "Growth" },
  { title: "Learn something new", emoji: "🎓", type: "daily", category: "Growth" },
  { title: "Review daily goals", emoji: "📋", type: "daily", category: "Growth" },
  { title: "Wake up early", emoji: "⏰", type: "daily", category: "Growth" },
  { title: "Make the bed", emoji: "🛏️", type: "daily", category: "Growth" },
  { title: "Plan tomorrow", emoji: "📅", type: "daily", category: "Growth" },
  { title: "Inbox zero", emoji: "📧", type: "daily", category: "Growth" },
  { title: "No procrastination", emoji: "⚡", type: "daily", category: "Growth" },
  { title: "Practice a skill", emoji: "🎯", type: "daily", category: "Growth" },
  { title: "Study for 1 hour", emoji: "📚", type: "daily", category: "Growth" },
  { title: "Work on side project", emoji: "💻", type: "daily", category: "Growth" },
  { title: "Practice a hobby", emoji: "🎨", type: "daily", category: "Growth" },
  { title: "Listen to a podcast", emoji: "🎧", type: "daily", category: "Growth" },
  { title: "Write 500 words", emoji: "✍️", type: "daily", category: "Growth" },
  { title: "Take a photo", emoji: "📸", type: "daily", category: "Growth" },
  { title: "Play an instrument", emoji: "🎸", type: "daily", category: "Growth" },
  // Daily: relationships
  { title: "Connect with someone", emoji: "👋", type: "daily", category: "Relationships" },
  { title: "Random act of kindness", emoji: "💝", type: "daily", category: "Relationships" },
  // Weekly
  { title: "Call a friend or family", emoji: "📞", type: "weekly", category: "Relationships" },
  { title: "Meal prep for the week", emoji: "🥗", type: "weekly", category: "Health" },
  { title: "Batch cook meals", emoji: "🍲", type: "weekly", category: "Health" },
  { title: "Go for a long walk", emoji: "🥾", type: "weekly", category: "Health" },
  { title: "Deep clean one room", emoji: "🧹", type: "weekly", category: "Growth" },
  { title: "Organize workspace", emoji: "🗂️", type: "weekly", category: "Growth" },
  { title: "Review weekly goals", emoji: "🎯", type: "weekly", category: "Growth" },
  { title: "Try something new", emoji: "🆕", type: "weekly", category: "Growth" },
  { title: "Digital detox day", emoji: "🔌", type: "weekly", category: "Mind" },
  { title: "Review finances", emoji: "💰", type: "weekly", category: "Finance" },
  // Monthly
  { title: "Read a book", emoji: "📚", type: "monthly", category: "Growth" },
  { title: "Learn a new skill", emoji: "🧠", type: "monthly", category: "Growth" },
  { title: "Review monthly goals", emoji: "📊", type: "monthly", category: "Growth" },
  { title: "Try a new recipe", emoji: "👨‍🍳", type: "monthly", category: "Health" },
  { title: "Visit somewhere new", emoji: "🗺️", type: "monthly", category: "Growth" },
  { title: "Donate or declutter", emoji: "📦", type: "monthly", category: "Growth" },
  { title: "Self-care day", emoji: "🧖", type: "monthly", category: "Mind" },
  { title: "Connect with old friend", emoji: "🤝", type: "monthly", category: "Relationships" },
];

export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Suggestions whose title doesn't match a habit the user already has. */
export function unusedSuggestions(list: HabitSuggestion[], habits: Pick<Habit, "title">[]) {
  const have = new Set(habits.map((h) => h.title.trim().toLowerCase()));
  return list.filter((s) => !have.has(s.title.toLowerCase()));
}

/** The user's category with the suggestion's starter name, if it still exists. */
export function categoryIdFor(s: HabitSuggestion, categories: Category[]) {
  return categories.find((c) => c.name.trim().toLowerCase() === s.category.toLowerCase())?.id ?? null;
}

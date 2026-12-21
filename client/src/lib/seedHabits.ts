// Starter habits, copied from the "2026 - Habits Tracker" spreadsheet
// (Daily, Weekly and Monthly tabs). Loaded once, the first time the app opens.
import type { HabitType } from "@shared/schema";

export const seedCategories = [
  { key: "health", name: "Health", color: "#4F7D6B" },
  { key: "mind", name: "Mind", color: "#7C6BB0" },
  { key: "growth", name: "Growth", color: "#3B82F6" },
  { key: "relationships", name: "Relationships", color: "#E26D8A" },
  { key: "finance", name: "Finance", color: "#D4A24C" },
] as const;

type SeedCategoryKey = (typeof seedCategories)[number]["key"];

export const seedHabits: { title: string; emoji: string; type: HabitType; category: SeedCategoryKey }[] = [
  // Daily
  { type: "daily", emoji: "⏰", title: "Wake Up At 6 AM", category: "health" },
  { type: "daily", emoji: "🏋️", title: "Workout ≥ 30 Minutes", category: "health" },
  { type: "daily", emoji: "🚿", title: "Cold Shower", category: "health" },
  { type: "daily", emoji: "🧘", title: "Meditate ≥ 10 min.", category: "mind" },
  { type: "daily", emoji: "📓", title: "Morning Journal ≥ 10 min.", category: "mind" },
  { type: "daily", emoji: "📚", title: "Read ≥ 20 Pages", category: "growth" },
  { type: "daily", emoji: "🚶", title: "Walk ≥ 20 Minutes", category: "health" },
  { type: "daily", emoji: "🦉", title: "≥ 10 min. of Duolingo Lesson", category: "growth" },
  { type: "daily", emoji: "🌙", title: "Evening Journal ≥ 10 min.", category: "mind" },
  { type: "daily", emoji: "🚫", title: "No Alcohol", category: "health" },
  { type: "daily", emoji: "🛏️", title: "Bed by 10pm", category: "health" },
  { type: "daily", emoji: "💧", title: "Drink 64oz of Water", category: "health" },
  { type: "daily", emoji: "🎨", title: "15 min. of a Creative Hobby", category: "growth" },
  { type: "daily", emoji: "🍳", title: "Home-cooked Meal", category: "health" },
  { type: "daily", emoji: "💰", title: "No Spend Day", category: "finance" },
  { type: "daily", emoji: "📸", title: "Take a Unique Photo", category: "growth" },
  { type: "daily", emoji: "🙏", title: "Share Gratitude with Someone", category: "relationships" },
  { type: "daily", emoji: "💛", title: "Intentional Act of Kindness", category: "relationships" },
  { type: "daily", emoji: "👂", title: "15 Min. of Mindful Listening", category: "relationships" },

  // Weekly
  { type: "weekly", emoji: "🍷", title: "1 Drink Per Week", category: "health" },
  { type: "weekly", emoji: "🏃", title: "1 ≥2 Mile, Zone 5 Run", category: "health" },
  { type: "weekly", emoji: "📵", title: "Social Media Free Weekend", category: "mind" },
  { type: "weekly", emoji: "❤️", title: "Date Night With Jade", category: "relationships" },
  { type: "weekly", emoji: "📞", title: "Reach Out To My Closest Friends", category: "relationships" },
  { type: "weekly", emoji: "✍️", title: "Deep Dive Journaling Session", category: "mind" },
  { type: "weekly", emoji: "🎯", title: "Review 2027 Goals", category: "growth" },
  { type: "weekly", emoji: "📊", title: "Review Finances", category: "finance" },

  // Monthly
  { type: "monthly", emoji: "🧩", title: "New Skill or Hobby", category: "growth" },
  { type: "monthly", emoji: "📖", title: "2 Books A Month", category: "growth" },
  { type: "monthly", emoji: "🤝", title: "Meet With My Mentor", category: "growth" },
  { type: "monthly", emoji: "🥾", title: "1 Moderately Challenging Hike", category: "health" },
  { type: "monthly", emoji: "📈", title: "Invest $100/mo in Investments", category: "finance" },
  { type: "monthly", emoji: "🏦", title: "Invest $1,000/mo in Savings", category: "finance" },
  { type: "monthly", emoji: "🍻", title: "Hang Out With Friends", category: "relationships" },
  { type: "monthly", emoji: "🎵", title: "1 Concert a Month", category: "relationships" },
  { type: "monthly", emoji: "💵", title: "Review Finances", category: "finance" },
  { type: "monthly", emoji: "🧭", title: "Review Goals & Mission Alignment", category: "growth" },
  { type: "monthly", emoji: "🤲", title: "Volunteer", category: "relationships" },
  { type: "monthly", emoji: "🥞", title: 'Monthly "Bro Brunch"', category: "relationships" },
];

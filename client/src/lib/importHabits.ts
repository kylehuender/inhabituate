// Turns a pasted habit plan into areas and habits.
//
// Understands lists like:
//   1. Self-awareness
//   Develop a deeper understanding of yourself.
//   Daily: Journal for five minutes in Day One.
//   Weekly: Reflect on one recurring behavioral pattern.
//
// and picks sensible settings from the wording: amounts ("20 minutes",
// "three times", "two friends"), write-in habits ("Write down…"), Day One,
// "when it comes up" habits, routine (morning/evening) and an emoji.

import type { HabitAmount, HabitType, TimeOfDay } from "@shared/schema";

export type ParsedArea = { name: string; description: string | null; emoji: string; color: string };
export type ParsedHabit = {
  title: string;
  type: HabitType;
  area: string | null;
  emoji: string;
  amount: HabitAmount | null;
  prompt: string | null;
  dayOne: boolean;
  situational: boolean;
  /** Qualitative habit: ask how you showed up (1–7). */
  rate: boolean;
  timeOfDay: TimeOfDay | null;
  bonus: boolean;
};
export type ParseResult = { areas: ParsedArea[]; habits: ParsedHabit[]; skipped: string[] };

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, fifty: 50, sixty: 60, ninety: 90,
};
const NUM = String.raw`(\d+|${Object.keys(NUM_WORDS).sort((a, b) => b.length - a.length).join("|")})`;
const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s.toLowerCase()] ?? 0);

const TYPE_WORDS: Record<string, HabitType> = {
  daily: "daily", day: "daily", everyday: "daily",
  weekly: "weekly", week: "weekly",
  monthly: "monthly", month: "monthly",
  quarterly: "quarterly", quarter: "quarterly",
};

const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899", "#84cc16", "#06b6d4", "#f59e0b"];

const AREA_EMOJI: [RegExp, string][] = [
  [/relation|love|family|friend|connect/i, "❤️"],
  [/aware|reflect|self[- ]?know/i, "🪞"],
  [/purpose|direction|vision/i, "🧭"],
  [/physical|health|well[- ]?being|fitness|body/i, "💪"],
  [/presen|gratitude|mindful|calm/i, "🌿"],
  [/courage|vulnerab|brave|confiden/i, "🦁"],
  [/growth|learn|curio|mind/i, "🌱"],
  [/disciplin|responsib|accountab|habit/i, "🎯"],
  [/play|creativ|adventure|fun|joy/i, "🎨"],
  [/contribut|generos|giv|kind|service/i, "🤝"],
  [/financ|money|wealth/i, "💰"],
  [/career|work|craft/i, "💼"],
  [/spirit|faith/i, "🕊️"],
];

// First match wins, so the more specific rules come first.
const HABIT_EMOJI: [RegExp, string][] = [
  [/day one|journal/i, "📓"],
  [/meditat|breath/i, "🧘"],
  [/grateful|gratitude|appreciat/i, "🙏"],
  [/acted out of habit|pattern/i, "🪞"],
  [/\b(time|minutes|connecting) with\b|connect/i, "❤️"],
  [/\bread\b|pages/i, "📚"],
  [/workout|move your body|exercise/i, "🏋️"],
  [/walk/i, "🚶"],
  [/outdoors?\b|nature/i, "🌳"],
  [/guitar|music|song/i, "🎸"],
  [/meal|coffee/i, "☕"],
  [/phone|screen/i, "📵"],
  [/\bask\b|clarifying|express|check-in|conversation|share\b/i, "💬"],
  [/kindness|help someone|lighten|give your time|\bcause\b/i, "🤝"],
  [/creat/i, "🎨"],
  [/shared experience|someone you love/i, "❤️"],
  [/only one thing|multitask/i, "🎯"],
  [/intention|priorit|purpose|mission|values|objective/i, "🧭"],
  [/learn|concept|subject|assumption|belief|opinion/i, "💡"],
  [/friend|contact/i, "👋"],
  [/responsibilit/i, "📋"],
  [/adventure/i, "🗺️"],
  [/new experience|novelty|outside your comfort|unfamiliar|success isn't guaranteed/i, "🚀"],
  [/procrastinat|avoiding|commitment|\btask\b/i, "✅"],
  [/mistake|ownership|admit/i, "🫡"],
  [/feeling|pause/i, "🫀"],
  [/recovery|rest\b|personal time|uninterrupted/i, "🛋️"],
  [/savor|notice|moment|memory|one thing/i, "✨"],
  [/enjoyment|fun|play/i, "🎈"],
];

const DAILY_UNITS = ["pages", "glasses", "times", "steps", "reps", "push-ups", "pushups", "chapters", "cups"];
const WRITE_IN = /^(write down|write|identify|reflect on|reflect|examine|notice and|assess|establish|capture|review)\b/i;
const SITUATIONAL = [
  /\bwhen (one|it|they|something|you) (occurs?|comes? up|happens?|arises?)\b/i,
  /\binstead of\b/i,
  /\bbefore (making|consulting|reacting|responding)\b/i,
  /\bwhen you don'?t know\b/i,
];

function pick<T>(rules: [RegExp, T][], text: string, fallback: T): T {
  for (const [re, v] of rules) if (re.test(text)) return v;
  return fallback;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => s.trim().replace(/^[-*•·]\s*/, "").replace(/\s+/g, " ").replace(/[.;]+$/, "");

/** Reads the habit's settings from its wording. */
export function interpret(title: string, type: HabitType): Omit<ParsedHabit, "title" | "type" | "area" | "bonus"> {
  const t = title.toLowerCase();
  let amount: HabitAmount | null = null;

  // "for five minutes", "15 uninterrupted minutes", "a 10-minute break", "at least 20 minutes"
  const mins = new RegExp(String.raw`\b${NUM}\b(?:\s+[a-z,-]+){0,2}?[\s-]+min(?:ute)?s?\b`, "i").exec(t);
  if (mins && toNum(mins[1]) >= 2) amount = { target: toNum(mins[1]), unit: "min" };

  // "pause three times"
  if (!amount) {
    const times = new RegExp(String.raw`\b${NUM}\s+times\b`, "i").exec(t);
    if (times && toNum(times[1]) >= 2) amount = { target: toNum(times[1]), unit: "times" };
  }

  // "read at least five pages" (daily) or "three workouts", "two friends" (weekly and up)
  if (!amount) {
    const re = new RegExp(String.raw`\b${NUM}\s+(?:[a-z-]+\s+)?([a-z-]+s)\b`, "gi");
    for (let m = re.exec(t); m; m = re.exec(t)) {
      const n = toNum(m[1]);
      const unit = m[2].toLowerCase();
      if (n < 2) continue;
      if (type === "daily" ? DAILY_UNITS.includes(unit) : !["things", "minutes", "hours", "days", "weeks", "months", "times"].includes(unit)) {
        amount = { target: n, unit };
        break;
      }
    }
  }

  const dayOne = /\bday one\b/i.test(title);
  const situational = SITUATIONAL.some((re) => re.test(title));
  // A short write-up suits reflective habits; Day One journaling is timed instead.
  const prompt = !amount && WRITE_IN.test(title) ? clean(title) : null;

  let timeOfDay: TimeOfDay | null = null;
  if (type === "daily") {
    if (/before checking your phone|most important things|\bmorning\b/i.test(title)) timeOfDay = "morning";
    else if (/grateful|you learned|journal|\bevening\b|\bnight\b/i.test(title)) timeOfDay = "evening";
  }

  // No count, write-up or journal: "did I?" isn't the whole story, so ask how it went.
  const rate = !amount && !prompt && !dayOne;
  return { emoji: pick(HABIT_EMOJI, title, "✅"), amount, prompt, dayOne, situational, rate, timeOfDay };
}

export function parsePlan(text: string): ParseResult {
  const areas: ParsedArea[] = [];
  const habits: ParsedHabit[] = [];
  const skipped: string[] = [];
  let area: ParsedArea | null = null;
  let expectDescription = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^document:?$/i.test(line)) continue;

    // "Daily: Journal for five minutes" (also "- Weekly – …")
    const hm = /^[-*•·]?\s*(daily|everyday|day|weekly|week|monthly|month|quarterly|quarter|yearly|annually|year)\s*[:\-–—]\s*(.+)$/i.exec(line);
    if (hm) {
      expectDescription = false;
      const type = TYPE_WORDS[hm[1].toLowerCase()];
      const title = cap(clean(hm[2]));
      if (!title) continue;
      if (!type) {
        skipped.push(`${cap(hm[1].toLowerCase())}: ${title}`);
        continue;
      }
      habits.push({ title, type, area: area?.name ?? null, bonus: false, ...interpret(title, type) });
      continue;
    }

    // "1. Self-awareness" or "## Self-awareness"
    const am = /^(?:\d+[.)]|#{1,4})\s*(.+)$/.exec(line);
    if (am) {
      const name = cap(clean(am[1]));
      area = { name, description: null, emoji: pick(AREA_EMOJI, name, "🧭"), color: COLORS[areas.length % COLORS.length] };
      areas.push(area);
      expectDescription = true;
      continue;
    }

    // The line under an area's name describes it.
    if (area && expectDescription && !area.description) {
      area.description = clean(line) + (/[.!?]$/.test(line) ? "" : "");
      expectDescription = false;
      continue;
    }
    skipped.push(line);
  }
  return { areas, habits, skipped };
}

// Optional AI coach: writes a short weekly letter with Claude, using the
// person's own Anthropic API key. It's off unless they turn it on in
// Settings. Only a summary of stats (habit names and percentages) is sent.
// The key stays in this browser's storage and is never put in backups.

import type { HabitWithCompletions } from "@shared/schema";
import { recentRecord, weeklyRecap, type Day } from "./coach";
import { habitStreaks, periodFor, scheduleLabel } from "./periods";

type Skipped = Record<"daily" | "weekly" | "monthly", Set<string>>;

const KEY_STORE = "inhabituate-ai-key";
export const AI_MODEL = "claude-opus-5-5";

export const getAiKey = () => localStorage.getItem(KEY_STORE) ?? "";
export const setAiKey = (k: string) => (k ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE));

/** The exact text that will be sent, so it can be shown before sending. */
export function statsSummary(habits: HabitWithCompletions[], skipped: Skipped, days: Day[], name: string | null, now = new Date()): string {
  const lines: string[] = [];
  const recap = weeklyRecap(habits, skipped, days, now);
  lines.push(`Name: ${name || "(not given)"}`);
  lines.push(`Today: ${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`);
  if (recap) {
    lines.push(
      `Last week (daily habits): ${recap.pct}% done${recap.prevPct !== null ? `, week before ${recap.prevPct}%` : ""}, ${recap.perfectDays} perfect day(s).`,
    );
  }
  lines.push("", "Habits (recent record, current streak):");
  for (const h of habits) {
    const r = recentRecord(h, skipped, now);
    if (!r.due) continue;
    const s = habitStreaks(h, skipped[h.type], now);
    const unit = h.type === "daily" ? "days" : h.type === "weekly" ? "weeks" : "months";
    const extra = [scheduleLabel(h), h.amount ? `goal ${h.amount.target} ${h.amount.unit}/day` : null, h.timeOfDay, h.why ? `why: "${h.why}"` : null]
      .filter(Boolean)
      .join("; ");
    lines.push(`- ${h.title} (${h.type}${extra ? `; ${extra}` : ""}): ${r.done} of last ${r.due} ${unit} (${r.pct}%), streak ${s.current}, best ${s.best}`);
  }
  return lines.join("\n");
}

const SYSTEM = `You are a warm, practical habit coach inside a habit-tracking app.
Write a short weekly letter (120-180 words) to the person, based only on the stats they share.
Celebrate one or two real wins with specific numbers, name the habit that most needs attention and give one small, concrete tweak for this week (for example a smaller goal, a different time of day, or stacking it after a habit that is going well).
If they wrote why a habit matters, use it. Be kind and direct, no guilt, no generic platitudes, no medical advice.
Plain text only: no markdown, no headings, no bullet points. Sign off as "Your coach".`;

export const thisWeekKey = (now = new Date()) => periodFor("weekly", now).key;

export async function writeLetter(summary: string): Promise<string> {
  const key = getAiKey();
  if (!key) throw new Error("Add your Anthropic API key in Settings first.");
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  // The key belongs to the person using the app and lives only on their phone.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  try {
    const response = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `Here are my habit stats:\n\n${summary}\n\nPlease write my letter for this week.` }],
    });
    if (response.stop_reason === "refusal") throw new Error("The coach couldn't write a letter this time. Try again later.");
    const text = response.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) throw new Error("The coach sent back an empty letter. Try again.");
    return text;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("That API key didn't work. Check it in Settings.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error("That API key isn't allowed to use this model.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Too many requests right now. Try again in a minute.");
    if (e instanceof Anthropic.APIConnectionError) throw new Error("Couldn't reach the coach. Check your connection.");
    if (e instanceof Anthropic.APIError) throw new Error(`The coach had a problem (${e.status ?? "error"}). Try again later.`);
    throw e;
  }
}

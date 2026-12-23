// Day One journal integration: opens the app with a new entry started.
// Uses Day One's public URL scheme (dayone2://post); nothing is sent anywhere else.

export function dayOneUrl(entry: string, tags: string[] = ["InHabituate"]): string {
  const q = new URLSearchParams({ entry });
  if (tags.length) q.set("tags", tags.join(","));
  return `dayone2://post?${q.toString().replace(/\+/g, "%20")}`;
}

/** The entry text for a habit check-off: a heading, the prompt, and what you wrote. */
export function dayOneEntry(habit: { emoji: string; title: string; prompt?: string | null }, text: string, when: Date = new Date()): string {
  const date = when.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const lines = [`# ${habit.emoji} ${habit.title}`, date, ""];
  if (habit.prompt && habit.prompt !== habit.title) lines.push(`**${habit.prompt}**`, "");
  if (text.trim()) lines.push(text.trim());
  return lines.join("\n");
}

export function openDayOne(entry: string) {
  window.location.href = dayOneUrl(entry);
}

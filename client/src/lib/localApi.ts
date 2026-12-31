// On-device data store.
//
// The screens were written against a REST API (/api/...). Rather than rewrite
// them, this module answers those same requests from data kept on the phone
// (localStorage). installLocalApi() routes every fetch("/api/...") here, so
// nothing ever leaves the device.

import type {
  Category,
  Habit,
  HabitCompletion,
  HabitType,
  HabitWithCompletions,
  SkippedPeriod,
  User,
} from "@shared/schema";
import { dailyAverage, setRatingCredit } from "./periods";

const STORAGE_KEY = "inhabituate-data-v1";
const BACKUP_FORMAT = "inhabituate-backup";

type Profile = Omit<User, "hasPassword" | "id">;

export type LocalData = {
  version: 1;
  profile: Profile;
  categories: Category[];
  habits: Habit[];
  /** Only completed entries are stored. */
  completions: HabitCompletion[];
  skipped: SkippedPeriod[];
  /** A short note per day, keyed by YYYY-MM-DD. */
  notes: Record<string, string>;
};

// ---------- helpers ----------

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function todayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyProfile(): Profile {
  return {
    firstName: null,
    lastName: null,
    email: null,
    profileImageUrl: null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
    curveEnabled: false,
    curveValue: 0,
    hasCompletedOnboarding: true,
    lastBackupAt: null,
    backupSnoozeUntil: null,
    badgeEnabled: false,
    startedAt: todayKey(),
  };
}

/** A brand-new install: nothing yet, and the welcome flow shows. */
function createSeedData(): LocalData {
  return { version: 1, profile: { ...emptyProfile(), hasCompletedOnboarding: false }, categories: [], habits: [], completions: [], skipped: [], notes: {} };
}

// ---------- persistence ----------

let cache: LocalData | null = null;

export function loadData(): LocalData {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      cache = normalize(JSON.parse(raw));
      return cache;
    }
  } catch (e) {
    console.error("Could not read saved habits", e);
  }
  cache = createSeedData();
  saveData(cache);
  return cache;
}

function saveData(data: LocalData) {
  cache = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function normalize(input: any): LocalData {
  if (!input || typeof input !== "object") throw new Error("Not a backup file");
  const arr = (v: any) => (Array.isArray(v) ? v : []);
  const habits: Habit[] = arr(input.habits);
  const notes: Record<string, string> = {};
  if (input.notes && typeof input.notes === "object") {
    for (const [k, v] of Object.entries(input.notes)) if (typeof v === "string" && v.trim()) notes[k] = v;
  }
  const profile = { ...emptyProfile(), ...(input.profile ?? {}) };
  if (!input.profile?.startedAt) {
    // Older data: treat the earliest habit as the start.
    profile.startedAt = habits.map((h) => h.createdAt).filter(Boolean).sort()[0] ?? todayKey();
  }
  return {
    version: 1,
    profile,
    categories: arr(input.categories),
    habits,
    completions: arr(input.completions).filter((c: HabitCompletion) => c.completed || (c.value ?? 0) > 0),
    skipped: arr(input.skipped),
    notes,
  };
}

/** A JSON string the user can save as a backup file. */
export function exportBackup(): string {
  return JSON.stringify({ format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), data: loadData() }, null, 2);
}

/** Replace everything with the contents of a backup file. Throws if the file isn't one. */
export function importBackup(text: string) {
  const parsed = JSON.parse(text);
  if (parsed?.format !== BACKUP_FORMAT || !parsed.data) {
    throw new Error("That file isn't an InHabituate backup.");
  }
  const data = normalize(parsed.data);
  const habitIds = new Set(data.habits.map((h) => h.id));
  if (data.habits.some((h) => !h.id || !h.title || !h.type)) throw new Error("The backup file is damaged.");
  data.completions = data.completions.filter((c) => habitIds.has(c.habitId));
  saveData(data);
}

/**
 * Wipe everything: habits, areas, check-offs, notes, coach and settings.
 * Only your name and the look you picked (accent, icon) stay.
 */
export function resetData() {
  const old = loadData().profile;
  const profile: Profile = { ...emptyProfile(), firstName: old.firstName, lastName: old.lastName, hasCompletedOnboarding: false };
  if (old.accent) profile.accent = old.accent;
  saveData({ version: 1, profile, categories: [], habits: [], completions: [], skipped: [], notes: {} });
  // Per-phone extras that belong to the old data.
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith("inhabituate-collapsed-") || ["inhabituate-timer", "inhabituate-group-by", "inhabituate-show-bonus", "inhabituate-ai-key", "inhabituate-period-view"].includes(k)) {
      localStorage.removeItem(k);
    }
  }
}

/** Ask the browser not to clear our storage when space runs low. */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* not supported; ignore */
  }
}

// ---------- request handling ----------

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function userView(p: Profile): User {
  return { id: "local", ...p, hasPassword: false };
}

function habitsView(data: LocalData): HabitWithCompletions[] {
  const cats = new Map(data.categories.map((c) => [c.id, c]));
  const byHabit = new Map<string, HabitCompletion[]>();
  for (const c of data.completions) {
    const list = byHabit.get(c.habitId);
    if (list) list.push(c);
    else byHabit.set(c.habitId, [c]);
  }
  const sorted = data.habits
    .map((h, i) => ({ h, i }))
    .sort((a, b) => (a.h.order ?? a.i) - (b.h.order ?? b.i) || a.i - b.i)
    .map((x) => x.h);
  return sorted.map((h) => ({
    ...h,
    category: h.categoryId ? cats.get(h.categoryId) ?? null : null,
    completions: byHabit.get(h.id) ?? [],
  }));
}

const HABIT_TYPES: HabitType[] = ["daily", "weekly", "monthly", "quarterly"];

function pickHabitFields(body: any): Partial<Habit> {
  const out: Partial<Habit> = {};
  if (typeof body?.title === "string") out.title = body.title.trim();
  if (typeof body?.emoji === "string") out.emoji = body.emoji;
  if (HABIT_TYPES.includes(body?.type)) out.type = body.type;
  if (body?.categoryId === null || typeof body?.categoryId === "string") out.categoryId = body.categoryId || null;
  if (body && "days" in body) {
    const days = Array.isArray(body.days) ? Array.from(new Set<number>(body.days.filter((d: any) => Number.isInteger(d) && d >= 1 && d <= 7))).sort() : [];
    out.days = days.length && days.length < 7 ? days : null;
  }
  if (body && "timesPerWeek" in body) {
    const n = Math.round(Number(body.timesPerWeek));
    out.timesPerWeek = n >= 2 && n <= 7 ? n : null;
  }
  if (body && "description" in body)
    out.description = typeof body.description === "string" && body.description.trim() ? body.description.trim().replace(/\s+/g, " ").slice(0, 300) : null;
  if (body && "why" in body) out.why = typeof body.why === "string" && body.why.trim() ? body.why.trim().slice(0, 200) : null;
  if (body && "timeOfDay" in body) out.timeOfDay = ["morning", "afternoon", "evening"].includes(body.timeOfDay) ? body.timeOfDay : null;
  if (body && "amount" in body) {
    const t = Math.round(Number(body.amount?.target));
    const unit = typeof body.amount?.unit === "string" ? body.amount.unit.trim().slice(0, 20) : "";
    out.amount = t >= 2 && t <= 10000 && unit ? { target: t, unit } : null;
  }
  if (body && "after" in body) out.after = typeof body.after === "string" && body.after ? body.after : null;
  if (body && "situational" in body) out.situational = !!body.situational;
  if (body && "dayOne" in body) out.dayOne = !!body.dayOne;
  if (body && "bonus" in body) out.bonus = !!body.bonus;
  if (body && "rate" in body) out.rate = !!body.rate;
  if (body && "prompt" in body) out.prompt = typeof body.prompt === "string" && body.prompt.trim() ? body.prompt.trim().slice(0, 200) : null;
  if (body && Array.isArray(body.pauses)) {
    out.pauses = body.pauses
      .filter((x: any) => typeof x?.from === "string" && (x.to === null || typeof x.to === "string"))
      .map((x: any) => ({ from: x.from, to: x.to }));
  }
  return out;
}

/** Overall grade: the average of each day's completion % for the selected year (daily habits only). */
function overallStats(data: LocalData, year: number) {
  const habits = habitsView(data);
  const daily = habits.filter((h) => h.type === "daily");
  const empty = { percentage: 0, totalCompleted: 0, totalHabits: habits.length };
  if (daily.length === 0) return empty;
  const skipped = new Set(data.skipped.filter((s) => s.type === "daily").map((s) => s.dateKey));
  setRatingCredit(!!data.profile.ratingCredit);
  const avg = dailyAverage(daily, new Date(year, 0, 1), new Date(year, 11, 31), skipped);
  let percentage = avg.pct;
  if (data.profile.curveEnabled && data.profile.curveValue) {
    percentage = Math.min(100, Math.max(0, Math.round(percentage * (1 + data.profile.curveValue / 100))));
  }
  return { percentage, totalCompleted: avg.completed, totalHabits: habits.length };
}

/** Build a new habit from request fields (shared by create and import). */
function newHabit(data: LocalData, fields: Partial<Habit>, order: number): Habit {
  return {
    id: uid(),
    title: fields.title!,
    emoji: fields.emoji!,
    type: fields.type!,
    categoryId: fields.categoryId ?? null,
    createdAt: todayKey(),
    order,
    ...(fields.days !== undefined ? { days: fields.days } : {}),
    ...(fields.timesPerWeek !== undefined ? { timesPerWeek: fields.timesPerWeek } : {}),
    ...(fields.why ? { why: fields.why } : {}),
    ...(fields.description ? { description: fields.description } : {}),
    ...(fields.timeOfDay ? { timeOfDay: fields.timeOfDay } : {}),
    ...(fields.amount ? { amount: fields.amount } : {}),
    ...(fields.after && data.habits.some((h) => h.id === fields.after) ? { after: fields.after } : {}),
    ...(fields.situational ? { situational: true } : {}),
    ...(fields.dayOne ? { dayOne: true } : {}),
    ...(fields.bonus ? { bonus: true } : {}),
    ...(fields.rate ? { rate: true } : {}),
    ...(fields.prompt ? { prompt: fields.prompt } : {}),
  };
}

function pickCategoryFields(body: any): Partial<Category> {
  const out: Partial<Category> = {};
  if (typeof body?.name === "string") out.name = body.name.trim().slice(0, 60);
  if (typeof body?.color === "string") out.color = body.color;
  if (body && "emoji" in body) out.emoji = typeof body.emoji === "string" && body.emoji ? body.emoji : null;
  if (body && "description" in body) out.description = typeof body.description === "string" && body.description.trim() ? body.description.trim().slice(0, 200) : null;
  return out;
}

const nextOrder = (data: LocalData) => Math.max(-1, ...data.habits.map((h, i) => h.order ?? i)) + 1;

function handle(method: string, url: URL, body: any): { status: number; json?: unknown } {
  const data = loadData();
  const path = url.pathname.replace(/\/+$/, "");
  const parts = path.split("/").filter(Boolean); // ["api", resource, id?]
  const resource = parts[1];
  const id = parts[2] ? decodeURIComponent(parts[2]) : undefined;

  // --- profile ---
  if (path === "/api/auth/user" && method === "GET") return { status: 200, json: userView(data.profile) };
  if (path === "/api/auth/profile" && method === "PATCH") {
    const allowed = [
      "firstName",
      "lastName",
      "timezone",
      "curveEnabled",
      "curveValue",
      "hasCompletedOnboarding",
      "lastBackupAt",
      "backupSnoozeUntil",
      "badgeEnabled",
      "coach",
      "accent",
      "appIcon",
      "ai",
      "focusArea",
      "ratingCredit",
    ] as const;
    const profile = { ...data.profile };
    for (const k of allowed) if (body && k in body) (profile as any)[k] = body[k];
    saveData({ ...data, profile });
    return { status: 200, json: userView(profile) };
  }

  // --- habits ---
  if (resource === "habits") {
    if (!id && method === "GET") return { status: 200, json: habitsView(data) };
    if (id === "miss" && method === "POST") {
      const { habitId, key, missed } = body ?? {};
      const habit = data.habits.find((h) => h.id === habitId);
      if (!habit) throw new HttpError(404, "Habit not found");
      if (typeof key !== "string") throw new HttpError(400, "key is required");
      const set = new Set(habit.missedOn ?? []);
      if (missed) set.add(key);
      else set.delete(key);
      const updated = { ...habit, missedOn: Array.from(set).sort() };
      saveData({
        ...data,
        habits: data.habits.map((h) => (h.id === habitId ? updated : h)),
        // A period marked as not happening can't also be checked off.
        completions: missed ? data.completions.filter((c) => !(c.habitId === habitId && c.date === key)) : data.completions,
      });
      return { status: 200, json: updated };
    }

    if (id === "nochance" && method === "POST") {
      const { habitId, key, on } = body ?? {};
      const habit = data.habits.find((h) => h.id === habitId);
      if (!habit) throw new HttpError(404, "Habit not found");
      if (typeof key !== "string") throw new HttpError(400, "key is required");
      const set = new Set(habit.noChance ?? []);
      if (on) set.add(key);
      else set.delete(key);
      const updated = { ...habit, noChance: Array.from(set).sort() };
      saveData({
        ...data,
        habits: data.habits.map((h) => (h.id === habitId ? updated : h)),
        completions: on ? data.completions.filter((c) => !(c.habitId === habitId && c.date === key)) : data.completions,
      });
      return { status: 200, json: updated };
    }

    if (id === "import" && method === "POST") {
      // Adds areas and habits in one go. Areas are matched by name (case-insensitive).
      const cats = [...data.categories];
      const byName = new Map(cats.map((c) => [c.name.toLowerCase(), c]));
      for (const c of Array.isArray(body?.categories) ? body.categories : []) {
        const f = pickCategoryFields(c);
        if (!f.name) continue;
        const found = byName.get(f.name.toLowerCase());
        if (found) {
          Object.assign(found, { ...(f.description && !found.description ? { description: f.description } : {}), ...(f.emoji && !found.emoji ? { emoji: f.emoji } : {}) });
        } else {
          const cat: Category = { id: uid(), name: f.name, color: f.color || "#64748b", emoji: f.emoji ?? null, description: f.description ?? null };
          cats.push(cat);
          byName.set(cat.name.toLowerCase(), cat);
        }
      }
      let order = nextOrder(data);
      const added: Habit[] = [];
      for (const raw of Array.isArray(body?.habits) ? body.habits : []) {
        const f = pickHabitFields(raw);
        if (!f.title || !f.type) continue;
        f.emoji = f.emoji || "✅";
        if (typeof raw.category === "string") f.categoryId = byName.get(raw.category.toLowerCase())?.id ?? null;
        added.push(newHabit(data, f, order++));
      }
      saveData({ ...data, categories: cats.map((c) => ({ ...c })), habits: [...data.habits, ...added] });
      return { status: 201, json: { added: added.length, categories: cats.length - data.categories.length } };
    }

    if (id === "reorder" && method === "POST") {
      const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
      const pos = new Map(ids.map((x, i) => [x, i]));
      // Habits not in the list keep their place after the listed ones' slots.
      const current = habitsView(data).map((h) => h.id);
      const listed = current.filter((x) => pos.has(x)).sort((a, b) => pos.get(a)! - pos.get(b)!);
      let li = 0;
      const merged = current.map((x) => (pos.has(x) ? listed[li++] : x));
      const order = new Map(merged.map((x, i) => [x, i]));
      saveData({ ...data, habits: data.habits.map((h) => ({ ...h, order: order.get(h.id) ?? h.order })) });
      return { status: 200, json: { ok: true } };
    }
    if (id === "restore" && method === "POST") {
      const habit: Habit | undefined = body?.habit;
      if (!habit?.id || !habit.title || !HABIT_TYPES.includes(habit.type)) throw new HttpError(400, "Invalid data");
      if (data.habits.some((h) => h.id === habit.id)) return { status: 200, json: habit };
      const comps: HabitCompletion[] = Array.isArray(body?.completions) ? body.completions.filter((c: HabitCompletion) => c.habitId === habit.id) : [];
      const categoryId = habit.categoryId && data.categories.some((c) => c.id === habit.categoryId) ? habit.categoryId : null;
      saveData({ ...data, habits: [...data.habits, { ...habit, categoryId }], completions: [...data.completions, ...comps] });
      return { status: 201, json: habit };
    }
    if (!id && method === "POST") {
      const fields = pickHabitFields(body);
      if (!fields.title || !fields.emoji || !fields.type) throw new HttpError(400, "Invalid data");
      const habit = newHabit(data, fields, nextOrder(data));
      saveData({ ...data, habits: [...data.habits, habit] });
      return { status: 201, json: habit };
    }
    const existing = data.habits.find((h) => h.id === id);
    if (!existing) throw new HttpError(404, "Habit not found");
    if (method === "PATCH") {
      const updated = { ...existing, ...pickHabitFields(body) };
      if (updated.after === id) updated.after = null;
      // Amount changed: re-check which days reached the new target.
      const target = updated.amount?.target;
      const completions =
        "amount" in (body ?? {})
          ? data.completions
              .map((c) => {
                if (c.habitId !== id || c.value === undefined) return c;
                if (!target) return { ...c, completed: true, value: undefined };
                return { ...c, completed: c.value >= target };
              })
              .filter((c) => c.completed || (c.value ?? 0) > 0)
          : data.completions;
      saveData({ ...data, completions, habits: data.habits.map((h) => (h.id === id ? updated : h)) });
      return { status: 200, json: updated };
    }
    if (method === "DELETE") {
      const removed = { habit: existing, completions: data.completions.filter((c) => c.habitId === id) };
      saveData({
        ...data,
        habits: data.habits.filter((h) => h.id !== id),
        completions: data.completions.filter((c) => c.habitId !== id),
      });
      // Returned so the app can offer Undo.
      return { status: 200, json: removed };
    }
  }

  // --- categories ---
  if (resource === "categories") {
    if (!id && method === "GET") return { status: 200, json: data.categories };
    if (!id && method === "POST") {
      if (!body?.name || !body?.color) throw new HttpError(400, "Invalid data");
      const f = pickCategoryFields(body);
      const category: Category = { id: uid(), name: f.name!, color: f.color!, ...(f.emoji ? { emoji: f.emoji } : {}), ...(f.description ? { description: f.description } : {}) };
      saveData({ ...data, categories: [...data.categories, category] });
      return { status: 201, json: category };
    }
    const existing = data.categories.find((c) => c.id === id);
    if (!existing) throw new HttpError(404, "Category not found");
    if (method === "PATCH") {
      const updated = { ...existing, ...pickCategoryFields(body) };
      saveData({ ...data, categories: data.categories.map((c) => (c.id === id ? updated : c)) });
      return { status: 200, json: updated };
    }
    if (method === "DELETE") {
      saveData({
        ...data,
        categories: data.categories.filter((c) => c.id !== id),
        habits: data.habits.map((h) => (h.categoryId === id ? { ...h, categoryId: null } : h)),
      });
      return { status: 204 };
    }
  }

  // --- completions ---
  if (path === "/api/completions" && method === "POST") {
    const { habitId, date, completed } = body ?? {};
    if (!data.habits.some((h) => h.id === habitId)) throw new HttpError(404, "Habit not found");
    if (typeof date !== "string") throw new HttpError(400, "date is required");
    const rest = data.completions.filter((c) => !(c.habitId === habitId && c.date === date));
    const completion: HabitCompletion = { id: uid(), habitId, date, completed: !!completed };
    saveData({ ...data, completions: completed ? [...rest, completion] : rest });
    return { status: 200, json: completion };
  }

  if (path === "/api/completions/batch" && method === "POST") {
    const { habitId } = body ?? {};
    const add: string[] = Array.isArray(body?.add) ? body.add.filter((x: any) => typeof x === "string") : [];
    const remove: string[] = Array.isArray(body?.remove) ? body.remove.filter((x: any) => typeof x === "string") : [];
    if (!data.habits.some((h) => h.id === habitId)) throw new HttpError(404, "Habit not found");
    const drop = new Set([...add, ...remove]);
    const rest = data.completions.filter((c) => !(c.habitId === habitId && drop.has(c.date)));
    saveData({ ...data, completions: [...rest, ...add.map((date) => ({ id: uid(), habitId, date, completed: true }))] });
    return { status: 200, json: { ok: true } };
  }

  if (path === "/api/completions/value" && method === "POST") {
    const { habitId, date } = body ?? {};
    const habit = data.habits.find((h) => h.id === habitId);
    if (!habit) throw new HttpError(404, "Habit not found");
    if (typeof date !== "string") throw new HttpError(400, "date is required");
    const value = Math.max(0, Math.min(100000, Math.round(Number(body?.value) * 10) / 10 || 0));
    const target = habit.amount?.target ?? 1;
    const rest = data.completions.filter((c) => !(c.habitId === habitId && c.date === date));
    const prev = data.completions.find((c) => c.habitId === habitId && c.date === date);
    const completion: HabitCompletion = {
      id: uid(),
      habitId,
      date,
      completed: value >= target,
      value,
      ...(prev?.text ? { text: prev.text } : {}),
      ...(prev?.rating && value >= target ? { rating: prev.rating } : {}),
    };
    saveData({ ...data, completions: value > 0 ? [...rest, completion] : rest });
    return { status: 200, json: completion };
  }

  if (path === "/api/completions/text" && method === "POST") {
    // Write-in habits: check off with an answer (empty text keeps the check, drops the answer).
    const { habitId, date } = body ?? {};
    if (!data.habits.some((h) => h.id === habitId)) throw new HttpError(404, "Habit not found");
    if (typeof date !== "string") throw new HttpError(400, "date is required");
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2000) : "";
    const rest = data.completions.filter((c) => !(c.habitId === habitId && c.date === date));
    const prev = data.completions.find((c) => c.habitId === habitId && c.date === date);
    // Amount habits keep the amount logged (and stay done only if it reached the goal).
    const habit = data.habits.find((h) => h.id === habitId)!;
    const value = habit.amount ? prev?.value : undefined;
    const completion: HabitCompletion = {
      id: uid(),
      habitId,
      date,
      completed: habit.amount ? (value ?? 0) >= habit.amount.target : true,
      ...(value !== undefined ? { value } : {}),
      ...(text ? { text } : {}),
      ...(prev?.rating ? { rating: prev.rating } : {}),
    };
    saveData({ ...data, completions: [...rest, completion] });
    return { status: 200, json: completion };
  }

  if (path === "/api/completions/rating" && method === "POST") {
    // How you showed up (1–7) on a done period; null clears it.
    const { habitId, date } = body ?? {};
    if (typeof date !== "string") throw new HttpError(400, "date is required");
    const existing = data.completions.find((c) => c.habitId === habitId && c.date === date && c.completed);
    if (!existing) throw new HttpError(404, "Check it off first");
    const r = Math.round(Number(body?.rating));
    const updated: HabitCompletion = { ...existing };
    if (r >= 1 && r <= 7) updated.rating = r;
    else delete updated.rating;
    saveData({ ...data, completions: data.completions.map((c) => (c === existing ? updated : c)) });
    return { status: 200, json: updated };
  }

  // --- notes ---
  if (path === "/api/notes" && method === "GET") return { status: 200, json: data.notes };
  if (path === "/api/notes" && method === "PUT") {
    const { date, text } = body ?? {};
    if (typeof date !== "string") throw new HttpError(400, "date is required");
    const notes = { ...data.notes };
    if (typeof text === "string" && text.trim()) notes[date] = text.trim().slice(0, 500);
    else delete notes[date];
    saveData({ ...data, notes });
    return { status: 200, json: notes };
  }

  // --- skipped periods ---
  if (path === "/api/skipped-periods" && method === "GET") return { status: 200, json: data.skipped };
  if (path === "/api/skipped-periods/toggle" && method === "POST") {
    const { dateKey, type } = body ?? {};
    if (!dateKey || !HABIT_TYPES.includes(type)) throw new HttpError(400, "dateKey and type are required");
    const exists = data.skipped.some((s) => s.dateKey === dateKey && s.type === type);
    saveData({
      ...data,
      skipped: exists
        ? data.skipped.filter((s) => !(s.dateKey === dateKey && s.type === type))
        : [...data.skipped, { id: uid(), dateKey, type }],
    });
    return { status: 200, json: { skipped: !exists } };
  }

  // --- stats ---
  if (path === "/api/stats/overall" && method === "GET") {
    const year = parseInt(url.searchParams.get("year") ?? "", 10) || new Date().getFullYear();
    return { status: 200, json: overallStats(data, year) };
  }

  throw new HttpError(404, `Unknown request: ${method} ${path}`);
}

/** Route fetch("/api/...") to the on-device store. */
export function installLocalApi() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
      return realFetch(input as RequestInfo, init);
    }
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let body: any = undefined;
    if (typeof init?.body === "string" && init.body) body = JSON.parse(init.body);
    try {
      const { status, json } = handle(method, url, body);
      return new Response(status === 204 || json === undefined ? null : JSON.stringify(json), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const message = e instanceof Error ? e.message : "Something went wrong";
      if (status === 500) console.error(e);
      return new Response(JSON.stringify({ message }), { status, headers: { "Content-Type": "application/json" } });
    }
  };
}

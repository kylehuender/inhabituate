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
import { seedCategories, seedHabits } from "./seedHabits";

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
  };
}

function createSeedData(): LocalData {
  const start = todayKey();
  const catIds = new Map<string, string>();
  const categories: Category[] = seedCategories.map((c) => {
    const id = uid();
    catIds.set(c.key, id);
    return { id, name: c.name, color: c.color };
  });
  const habits: Habit[] = seedHabits.map((h) => ({
    id: uid(),
    title: h.title,
    emoji: h.emoji,
    type: h.type,
    categoryId: catIds.get(h.category) ?? null,
    createdAt: start,
  }));
  return { version: 1, profile: emptyProfile(), categories, habits, completions: [], skipped: [] };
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
  return {
    version: 1,
    profile: { ...emptyProfile(), ...(input.profile ?? {}) },
    categories: arr(input.categories),
    habits: arr(input.habits),
    completions: arr(input.completions).filter((c: HabitCompletion) => c.completed),
    skipped: arr(input.skipped),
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

/** Wipe everything and start again with the starter habits. */
export function resetData() {
  saveData(createSeedData());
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
  return data.habits.map((h) => ({
    ...h,
    category: h.categoryId ? cats.get(h.categoryId) ?? null : null,
    completions: byHabit.get(h.id) ?? [],
  }));
}

const HABIT_TYPES: HabitType[] = ["daily", "weekly", "monthly"];

function pickHabitFields(body: any): Partial<Habit> {
  const out: Partial<Habit> = {};
  if (typeof body?.title === "string") out.title = body.title.trim();
  if (typeof body?.emoji === "string") out.emoji = body.emoji;
  if (HABIT_TYPES.includes(body?.type)) out.type = body.type;
  if (body?.categoryId === null || typeof body?.categoryId === "string") out.categoryId = body.categoryId || null;
  return out;
}

/** Overall grade: the average of each day's completion % for the selected year (daily habits only). */
function overallStats(data: LocalData, year: number) {
  const habits = habitsView(data);
  const daily = habits.filter((h) => h.type === "daily");
  const empty = { percentage: 0, totalCompleted: 0, totalHabits: habits.length };
  if (daily.length === 0) return empty;

  const today = new Date();
  const todayStr = todayKey(today);
  const end =
    year === today.getFullYear() ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
    : year < today.getFullYear() ? new Date(year, 11, 31)
    : null;
  if (!end) return empty;

  const skipped = new Set(data.skipped.filter((s) => s.type === "daily").map((s) => s.dateKey));
  const done = new Set(data.completions.map((c) => `${c.habitId}|${c.date}`));

  let sum = 0;
  let days = 0;
  let totalCompleted = 0;
  for (let d = new Date(year, 0, 1); d <= end; d.setDate(d.getDate() + 1)) {
    const key = todayKey(d);
    if (skipped.has(key)) continue;
    let total = 0;
    let completed = 0;
    for (const h of daily) {
      if ((h.createdAt || todayStr) > key) continue;
      total++;
      if (done.has(`${h.id}|${key}`)) completed++;
    }
    if (total > 0) {
      sum += (completed / total) * 100;
      totalCompleted += completed;
      days++;
    }
  }

  let percentage = days > 0 ? Math.round(sum / days) : 0;
  if (data.profile.curveEnabled && data.profile.curveValue) {
    percentage = Math.min(100, Math.max(0, Math.round(percentage * (1 + data.profile.curveValue / 100))));
  }
  return { percentage, totalCompleted, totalHabits: habits.length };
}

function handle(method: string, url: URL, body: any): { status: number; json?: unknown } {
  const data = loadData();
  const path = url.pathname.replace(/\/+$/, "");
  const parts = path.split("/").filter(Boolean); // ["api", resource, id?]
  const resource = parts[1];
  const id = parts[2] ? decodeURIComponent(parts[2]) : undefined;

  // --- profile ---
  if (path === "/api/auth/user" && method === "GET") return { status: 200, json: userView(data.profile) };
  if (path === "/api/auth/profile" && method === "PATCH") {
    const allowed = ["firstName", "lastName", "timezone", "curveEnabled", "curveValue", "hasCompletedOnboarding"] as const;
    const profile = { ...data.profile };
    for (const k of allowed) if (body && k in body) (profile as any)[k] = body[k];
    saveData({ ...data, profile });
    return { status: 200, json: userView(profile) };
  }

  // --- habits ---
  if (resource === "habits") {
    if (!id && method === "GET") return { status: 200, json: habitsView(data) };
    if (!id && method === "POST") {
      const fields = pickHabitFields(body);
      if (!fields.title || !fields.emoji || !fields.type) throw new HttpError(400, "Invalid data");
      const habit: Habit = {
        id: uid(),
        title: fields.title,
        emoji: fields.emoji,
        type: fields.type,
        categoryId: fields.categoryId ?? null,
        createdAt: todayKey(),
      };
      saveData({ ...data, habits: [...data.habits, habit] });
      return { status: 201, json: habit };
    }
    const existing = data.habits.find((h) => h.id === id);
    if (!existing) throw new HttpError(404, "Habit not found");
    if (method === "PATCH") {
      const updated = { ...existing, ...pickHabitFields(body) };
      saveData({ ...data, habits: data.habits.map((h) => (h.id === id ? updated : h)) });
      return { status: 200, json: updated };
    }
    if (method === "DELETE") {
      saveData({
        ...data,
        habits: data.habits.filter((h) => h.id !== id),
        completions: data.completions.filter((c) => c.habitId !== id),
      });
      return { status: 204 };
    }
  }

  // --- categories ---
  if (resource === "categories") {
    if (!id && method === "GET") return { status: 200, json: data.categories };
    if (!id && method === "POST") {
      if (!body?.name || !body?.color) throw new HttpError(400, "Invalid data");
      const category: Category = { id: uid(), name: String(body.name).trim(), color: String(body.color) };
      saveData({ ...data, categories: [...data.categories, category] });
      return { status: 201, json: category };
    }
    const existing = data.categories.find((c) => c.id === id);
    if (!existing) throw new HttpError(404, "Category not found");
    if (method === "PATCH") {
      const updated = {
        ...existing,
        ...(typeof body?.name === "string" ? { name: body.name.trim() } : {}),
        ...(typeof body?.color === "string" ? { color: body.color } : {}),
      };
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

import type { HabitWithCompletions } from "@shared/schema";
import type { Day } from "./coach";
import { calculateGrade, gradeHex } from "./gradeUtils";
import { addDaysTo, dateKey, habitStreaks, periodFor } from "./periods";
import { shareOrDownload } from "./files";

type Skipped = Record<"daily" | "weekly" | "monthly", Set<string>>;

export type WeekCard = {
  label: string;
  pct: number | null;
  perfectDays: number;
  dayPcts: (number | null)[]; // Mon..Sun, null = no data / future
  streaks: { emoji: string; title: string; days: number }[];
  name: string | null;
};

/** This week so far (Monday to today), for sharing with a friend. */
export function weekCardData(habits: HabitWithCompletions[], skipped: Skipped, days: Day[], name: string | null, now = new Date()): WeekCard {
  const current = buildCard(habits, skipped, days, name, now, periodFor("weekly", now));
  // Early in the week there's little to show, so share last week instead.
  if (current.dayPcts.filter((x) => x !== null).length >= 2) return current;
  const last = buildCard(habits, skipped, days, name, now, periodFor("weekly", addDaysTo(now, -7)));
  return last.pct === null ? current : last;
}

function buildCard(
  habits: HabitWithCompletions[],
  skipped: Skipped,
  days: Day[],
  name: string | null,
  now: Date,
  week: ReturnType<typeof periodFor>,
): WeekCard {
  const today = dateKey(now);
  const map = new Map(days.map((d) => [d.key, d]));
  const dayPcts: (number | null)[] = [];
  let sum = 0;
  let n = 0;
  let perfectDays = 0;
  for (let i = 0; i < 7; i++) {
    const k = dateKey(addDaysTo(week.start, i));
    const d = map.get(k);
    if (!d || k > today || d.skipped || d.due === 0) {
      dayPcts.push(null);
      continue;
    }
    const pct = Math.round((d.done / d.due) * 100);
    // Today only counts toward the average once something's done.
    if (k === today && d.done === 0) {
      dayPcts.push(null);
      continue;
    }
    dayPcts.push(pct);
    sum += pct;
    n++;
    if (d.done === d.due) perfectDays++;
  }
  const streaks = habits
    .filter((h) => h.type === "daily")
    .map((h) => ({ emoji: h.emoji, title: h.title, days: habitStreaks(h, skipped.daily, now).current }))
    .filter((s) => s.days >= 2)
    .sort((a, b) => b.days - a.days)
    .slice(0, 3);
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { label: `${fmt(week.start)} – ${fmt(week.end)}`, pct: n ? Math.round(sum / n) : null, perfectDays, dayPcts, streaks, name };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the card as a 1080×1350 PNG (Instagram portrait size). */
export async function renderWeekCard(card: WeekCard, accent = "#4A915C"): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const font = (size: number, weight = 600) => `${weight} ${size}px -apple-system, "SF Pro Display", "Segoe UI", Roboto, sans-serif`;

  // background
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, accent);
  g.addColorStop(1, "#1F3A2A");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = font(40, 600);
  ctx.fillText(card.name ? `${card.name}'s week` : "My week", 80, 140);
  ctx.fillStyle = "#fff";
  ctx.font = font(64, 800);
  ctx.fillText(card.label, 80, 220);

  // grade panel
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  roundRect(ctx, 80, 290, W - 160, 380, 48);
  ctx.fill();
  const grade = card.pct === null ? "–" : calculateGrade(card.pct);
  ctx.fillStyle = card.pct === null ? "#8A9690" : gradeHex(card.pct);
  ctx.font = font(220, 800);
  ctx.fillText(grade, 140, 540);
  ctx.fillStyle = "#1B2420";
  ctx.font = font(64, 700);
  ctx.fillText(card.pct === null ? "Just getting started" : `${card.pct}% done`, 540, 440);
  ctx.fillStyle = "#5B6761";
  ctx.font = font(44, 500);
  ctx.fillText(`🌟 ${card.perfectDays} perfect day${card.perfectDays === 1 ? "" : "s"}`, 540, 520);

  // day bars
  const letters = ["M", "T", "W", "T", "F", "S", "S"];
  const bw = 96;
  const gap = (W - 160 - bw * 7) / 6;
  const top = 760;
  const bh = 220;
  card.dayPcts.forEach((p, i) => {
    const x = 80 + i * (bw + gap);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    roundRect(ctx, x, top, bw, bh, 24);
    ctx.fill();
    if (p !== null && p > 0) {
      const h = Math.max(24, (bh * p) / 100);
      ctx.fillStyle = "#fff";
      roundRect(ctx, x, top + bh - h, bw, h, 24);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = font(36, 700);
    ctx.textAlign = "center";
    ctx.fillText(letters[i], x + bw / 2, top + bh + 56);
    ctx.textAlign = "left";
  });

  // streaks
  let y = 1130;
  ctx.font = font(40, 600);
  for (const s of card.streaks) {
    ctx.fillStyle = "#fff";
    const text = `${s.emoji} ${s.title}`;
    const max = W - 160 - 260;
    let t = text;
    while (ctx.measureText(t).width > max && t.length > 4) t = t.slice(0, -2);
    ctx.fillText(t === text ? t : `${t}…`, 80, y);
    ctx.textAlign = "right";
    ctx.fillText(`🔥 ${s.days} days`, W - 80, y);
    ctx.textAlign = "left";
    y += 60;
  }

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = font(32, 600);
  ctx.textAlign = "center";
  ctx.fillText("InHabituate", W / 2, H - 50);

  return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't draw the card"))), "image/png"));
}

export async function shareWeekCard(card: WeekCard, accent?: string) {
  const blob = await renderWeekCard(card, accent);
  return shareOrDownload(new File([blob], `my-week-${dateKey(new Date())}.png`, { type: "image/png" }), "My week in habits");
}

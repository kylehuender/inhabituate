// Builds an .xlsx workbook laid out like the original Google Sheet:
// one tab per frequency ("Daily Tracker", "Weekly Tracker", "Monthly Tracker"),
// a row per habit with its grade, then one column per day/week/month.
// Google Sheets opens it with File > Import (or just open it from Drive).

import { strToU8, zipSync } from "fflate";
import type { HabitType, HabitWithCompletions } from "@shared/schema";
import { calculateGrade } from "./gradeUtils";
import { habitYearStat, isDone, isScheduled, periodFor, periodStat, periodsInYear, type Period } from "./periods";

type Cell = string | number | boolean | null;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function colName(i: number): string {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellXml(v: Cell, ref: string): string {
  if (v === null || v === "") return "";
  if (typeof v === "boolean") return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

function sheetXml(rows: Cell[][], widths: number[], freeze: { cols: number; rows: number }): string {
  const body = rows
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cellXml(v, `${colName(ci)}${ri + 1}`)).join("")}</row>`)
    .join("");
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const pane =
    freeze.cols || freeze.rows
      ? `<pane xSplit="${freeze.cols}" ySplit="${freeze.rows}" topLeftCell="${colName(freeze.cols)}${freeze.rows + 1}" activePane="bottomRight" state="frozen"/>`
      : "";
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>` +
    (cols ? `<cols>${cols}</cols>` : "") +
    `<sheetData>${body}</sheetData></worksheet>`
  );
}

function headerFor(type: HabitType, p: Period): string {
  if (type === "daily") return p.start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (type === "weekly") return `${p.short} (${p.sub})`;
  return p.label;
}

function trackerRows(
  type: HabitType,
  habits: HabitWithCompletions[],
  year: number,
  skipped: Set<string>,
  curve: { enabled: boolean; value: number },
  now: Date,
): Cell[][] {
  const periods = periodsInYear(type, year);
  const current = periodFor(type, now).key;
  const header: Cell[] = ["Habit", "Grade", "%", "", ...periods.map((p) => headerFor(type, p))];
  const rows: Cell[][] = [header];
  for (const h of habits) {
    const stat = habitYearStat(h, year, skipped, curve, now);
    const row: Cell[] = [`${h.emoji} ${h.title}`, stat.total ? calculateGrade(stat.pct) : "", stat.total ? stat.pct : "", ""];
    for (const p of periods) {
      if (p.key > current || !isScheduled(h, p.key)) row.push(null);
      else if (skipped.has(p.key)) row.push("skip");
      else {
        const done = isDone(h, p.key);
        row.push(p.key === current && !done ? null : done);
      }
    }
    rows.push(row);
  }
  // A bottom row with each column's completion %, like the sheet's daily totals.
  const totals: Cell[] = [type === "daily" ? "Day %" : type === "weekly" ? "Week %" : "Month %", "", "", ""];
  for (const p of periods) {
    if (p.key > current || skipped.has(p.key)) totals.push(null);
    else {
      const st = periodStat(habits, p.key);
      // The period in progress is left blank until it's finished, like the grades.
      totals.push(st.total && (p.key !== current || st.completed === st.total) ? st.pct : null);
    }
  }
  rows.push([], totals);
  return rows;
}

/** The workbook for one year, as a File ready to share. */
export function buildSpreadsheet(opts: {
  habits: HabitWithCompletions[];
  skippedByType: Record<HabitType, Set<string>>;
  notes: Record<string, string>;
  year: number;
  curve: { enabled: boolean; value: number };
  now?: Date;
}): File {
  const now = opts.now ?? new Date();
  const tabs: { name: string; xml: string }[] = [];
  for (const [type, name] of [
    ["daily", "Daily Tracker"],
    ["weekly", "Weekly Tracker"],
    ["monthly", "Monthly Tracker"],
    ["quarterly", "Quarterly Tracker"],
  ] as const) {
    const list = opts.habits.filter((h) => h.type === type);
    if (type === "quarterly" && !list.length) continue;
    const rows = trackerRows(type, list, opts.year, opts.skippedByType[type], opts.curve, now);
    const widths = [34, 7, 6, 2, ...Array(rows[0].length - 4).fill(type === "weekly" ? 16 : type === "daily" ? 8 : 11)];
    tabs.push({ name, xml: sheetXml(rows, widths, { cols: 4, rows: 1 }) });
  }
  const noteRows: Cell[][] = [["Date", "Note"]];
  for (const [k, v] of Object.entries(opts.notes).sort(([a], [b]) => a.localeCompare(b))) {
    if (k.startsWith(String(opts.year))) noteRows.push([k, v]);
  }
  tabs.push({ name: "Notes", xml: sheetXml(noteRows, [12, 80], { cols: 0, rows: 1 }) });

  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        tabs
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join("") +
        `</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>${tabs.map((t, i) => `<sheet name="${esc(t.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
        `</workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        tabs
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join("") +
        `</Relationships>`,
    ),
  };
  tabs.forEach((t, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(t.xml)));
  const zipped = zipSync(files, { level: 6 });
  return new File([zipped], `${opts.year} - Habits Tracker.xlsx`, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

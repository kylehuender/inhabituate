// Grade calculation utilities following the grading scale

export type Grade = "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C" | "C-" | "D+" | "D" | "D-" | "F";

export function calculateGrade(percentage: number): Grade {
  if (percentage >= 97) return "A+";
  if (percentage > 93) return "A";
  if (percentage > 90) return "A-";
  if (percentage > 87) return "B+";
  if (percentage > 83) return "B";
  if (percentage > 80) return "B-";
  if (percentage > 77) return "C+";
  if (percentage > 73) return "C";
  if (percentage > 70) return "C-";
  if (percentage > 67) return "D+";
  if (percentage > 63) return "D";
  if (percentage > 60) return "D-";
  return "F";
}

export function getGradeColor(grade: Grade): string {
  switch (grade) {
    case "A+":
    case "A":
    case "A-":
      return "text-emerald-600 dark:text-emerald-400";
    case "B+":
    case "B":
    case "B-":
      return "text-blue-600 dark:text-blue-400";
    case "C+":
    case "C":
    case "C-":
      return "text-yellow-600 dark:text-yellow-400";
    case "D+":
    case "D":
    case "D-":
      return "text-orange-600 dark:text-orange-400";
    case "F":
      return "text-red-600 dark:text-red-400";
  }
}

export function getGradeBgColor(grade: Grade): string {
  switch (grade) {
    case "A+":
    case "A":
    case "A-":
      return "bg-emerald-100 dark:bg-emerald-900/30";
    case "B+":
    case "B":
    case "B-":
      return "bg-blue-100 dark:bg-blue-900/30";
    case "C+":
    case "C":
    case "C-":
      return "bg-yellow-100 dark:bg-yellow-900/30";
    case "D+":
    case "D":
    case "D-":
      return "bg-orange-100 dark:bg-orange-900/30";
    case "F":
      return "bg-red-100 dark:bg-red-900/30";
  }
}

export function calculatePercentage(completed: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((completed / total) * 100);
}

// Get date info helpers
export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor(diff / oneDay);
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthName(monthIndex: number): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[monthIndex];
}

export function formatShortDate(date: Date): string {
  return `${getMonthName(date.getMonth())} ${date.getDate()}`;
}

export function applyCurve(percentage: number, curveEnabled: boolean, curveValue: number): number {
  if (!curveEnabled || curveValue === 0) return percentage;
  const adjusted = Math.round(percentage * (1 + curveValue / 100));
  return Math.max(0, Math.min(100, adjusted));
}

/** Solid colour for a grade, used for rings, bars and dots. */
export function gradeHex(percentage: number): string {
  const g = calculateGrade(percentage)[0];
  switch (g) {
    case "A": return "#2E9D6B";
    case "B": return "#3B82F6";
    case "C": return "#D9A21B";
    case "D": return "#EA7A2B";
    default: return "#E0484B";
  }
}

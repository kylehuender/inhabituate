import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { CalendarDays, CalendarRange, ChevronDown, ChevronLeft, Home, Plus, Settings, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useYear } from "@/components/year-provider";

const tabs = [
  { href: "/", label: "Today", icon: Home },
  { href: "/daily", label: "Daily", icon: Sun },
  { href: "/weekly", label: "Weekly", icon: CalendarDays },
  { href: "/monthly", label: "Monthly", icon: CalendarRange },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const TAB_BAR_HEIGHT = 64;

export function TabBar() {
  const [location] = useLocation();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/85 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Main"
    >
      <div className="mx-auto flex max-w-xl items-stretch justify-around" style={{ height: TAB_BAR_HEIGHT }}>
        {tabs.map((t) => {
          const active = t.href === "/" ? location === "/" : location.startsWith(t.href) || (t.href === "/monthly" && location.startsWith("/quarterly"));
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              data-testid={`tab-${t.label.toLowerCase()}`}
              className={cn(
                "pressable flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary/10")}>
                <t.icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.4 : 1.9} />
              </span>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Sticky page header: large title, optional back link and right-hand actions. */
export function PageHeader({
  title,
  eyebrow,
  back,
  right,
  children,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  back?: { href: string; label: string };
  right?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header
      className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto max-w-xl px-5 pb-3 pt-3">
        {back && title && <div className="mb-1">{<Link href={back.href} className="pressable -ml-1.5 inline-flex items-center gap-0.5 text-[15px] font-medium text-primary" data-testid="button-back">
              <ChevronLeft className="h-5 w-5" />
              {back.label}
            </Link>}</div>}
        <div className={cn("flex justify-between gap-3", title ? "items-end" : "items-center")}>
          <div className="min-w-0">
            {back && !title && <Link href={back.href} className="pressable -ml-1.5 inline-flex items-center gap-0.5 text-[15px] font-medium text-primary" data-testid="button-back">
            <ChevronLeft className="h-5 w-5" />
            {back.label}
          </Link>}
            {eyebrow && <p className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{eyebrow}</p>}
            {title && <h1 className="truncate text-[28px] font-bold leading-tight tracking-tight">{title}</h1>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2 pb-1">{right}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}

/** Page body with room for the tab bar and the + button. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cn("mx-auto max-w-xl px-5 pt-1", className)}
      style={{ paddingBottom: `calc(${TAB_BAR_HEIGHT + 96}px + env(safe-area-inset-bottom))` }}
    >
      {children}
    </main>
  );
}

export function YearPill() {
  const { selectedYear, setSelectedYear, availableYears } = useYear();
  return (
    <label className="pressable relative inline-flex h-9 items-center gap-1 rounded-full bg-card pl-3.5 pr-2.5 text-sm font-semibold shadow-sm ring-1 ring-border/70">
      {selectedYear}
      <ChevronDown className="h-4 w-4 text-muted-foreground" />
      <select
        aria-label="Year"
        data-testid="select-year"
        className="absolute inset-0 cursor-pointer opacity-0"
        value={selectedYear}
        onChange={(e) => setSelectedYear(Number(e.target.value))}
      >
        {availableYears.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Add habit"
      data-testid="button-add-habit"
      className="pressable fixed z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30"
      style={{
        right: "calc(20px + env(safe-area-inset-right))",
        bottom: `calc(${TAB_BAR_HEIGHT + 16}px + env(safe-area-inset-bottom))`,
      }}
    >
      <Plus className="h-6 w-6" strokeWidth={2.5} />
    </button>
  );
}

/** Section title used inside pages. */
export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between px-1">
      <h2 className="text-[15px] font-semibold">{children}</h2>
      {right && <div className="text-[13px] text-muted-foreground">{right}</div>}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ClipboardList, Hand, ListChecks, ShieldCheck, Sparkles, Star, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ImportSheet } from "@/components/import-sheet";
import { useHabits } from "@/lib/useHabits";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { HABIT_SUGGESTIONS, type HabitSuggestion } from "@/lib/habitSuggestions";
import { cn } from "@/lib/utils";

/** Common life areas to start from; habit ideas are tagged with these names. */
const STARTER_AREAS: { name: HabitSuggestion["category"]; emoji: string; color: string; description: string }[] = [
  { name: "Health", emoji: "💪", color: "#4F7D6B", description: "Body, sleep, food and movement" },
  { name: "Mind", emoji: "🧘", color: "#7C6BB0", description: "Calm, focus and attention" },
  { name: "Growth", emoji: "🌱", color: "#3B82F6", description: "Learning, skills and goals" },
  { name: "Relationships", emoji: "❤️", color: "#E26D8A", description: "Family, friends and people who matter" },
  { name: "Finance", emoji: "💰", color: "#D4A24C", description: "Money habits and saving" },
];

type Step = "hello" | "start" | "areas" | "habits" | "tour";

/** Mark the welcome as finished (or bring it back from Settings). */
export async function setOnboarded(done: boolean) {
  queryClient.setQueryData(["/api/auth/user"], (u: any) => (u ? { ...u, hasCompletedOnboarding: done } : u));
  await apiRequest("PATCH", "/api/auth/profile", { hasCompletedOnboarding: done });
  queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
}

/**
 * First-run welcome: your name, how you'd like to start (paste a list, pick
 * ideas, or start empty), optional life areas, and a three-card tour.
 * Shown on a fresh install and after Start over; every step can be skipped.
 */
export function Welcome() {
  const { profile, categories, habits, importHabits } = useHabits();
  const [step, setStep] = useState<Step>("hello");
  const [name, setName] = useState(profile?.firstName ?? "");
  const [areas, setAreas] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [path, setPath] = useState<"pick" | "empty" | "import" | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  // Each time the welcome opens (fresh install, Start over, Settings), begin at the start.
  const showing = profile?.hasCompletedOnboarding === false;
  useEffect(() => {
    if (!showing) return;
    setStep("hello");
    setName(profile?.firstName ?? "");
    setAreas(new Set());
    setPicked(new Set());
    setPath(null);
    setTourIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  // Back from the importer with habits added: on to the tips.
  useEffect(() => {
    if (path === "import" && !importOpen && habits.length > 0 && step === "start") setStep("tour");
  }, [path, importOpen, habits.length, step]);

  const ideas = useMemo(
    () => HABIT_SUGGESTIONS.filter((s) => (s.type === "daily" || s.type === "weekly") && areas.has(s.category)),
    [areas],
  );

  if (!profile || profile.hasCompletedOnboarding !== false) return null;

  const saveName = async () => {
    const n = name.trim();
    if (n && n !== profile.firstName) {
      queryClient.setQueryData(["/api/auth/user"], (u: any) => (u ? { ...u, firstName: n } : u));
      await apiRequest("PATCH", "/api/auth/profile", { firstName: n });
    }
    setStep("start");
  };

  // Areas (and picked habits) are added in one go.
  const addChosen = async (next: Step) => {
    const chosenAreas = STARTER_AREAS.filter((a) => areas.has(a.name) && !categories.some((c) => c.name === a.name));
    const chosenHabits = HABIT_SUGGESTIONS.filter((s) => picked.has(s.title));
    if (chosenAreas.length || chosenHabits.length) {
      setSaving(true);
      try {
        await importHabits.mutateAsync({
          categories: chosenAreas.map(({ name, emoji, color, description }) => ({ name, emoji, color, description })),
          habits: chosenHabits.map((s) => ({ title: s.title, emoji: s.emoji, type: s.type, categoryId: null, category: areas.has(s.category) ? s.category : null })),
        });
      } finally {
        setSaving(false);
      }
    }
    setStep(next);
  };

  const finish = () => setOnboarded(true);

  const toggle = (set: Set<string>, v: string, update: (s: Set<string>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    update(n);
  };

  const TOUR = [
    {
      icon: <Hand className="h-7 w-7" />,
      title: "Tap, swipe, hold",
      body: "Tap a habit to check it off. Swipe left to Skip it (doesn't count) or Hide it (counts as a miss), right for its stats. Hold it to edit.",
    },
    {
      icon: <Star className="h-7 w-7" />,
      title: "Core, bonus and how you showed up",
      body: "Core habits decide your grade; bonus ones only add to it. For habits without a clear yes or no, turn on “Rate how it went” and score each one 1–7.",
    },
    {
      icon: <ShieldCheck className="h-7 w-7" />,
      title: "Your habits stay on this phone",
      body: "Nothing is sent anywhere. Download a backup now and then from Settings, so you can move to a new phone.",
    },
  ];

  const back = (to: Step) => (
    <button type="button" onClick={() => setStep(to)} className="pressable -ml-2 mb-2 inline-flex items-center gap-1 rounded-full p-2 text-sm text-muted-foreground" aria-label="Back">
      <ArrowLeft className="h-4 w-4" /> Back
    </button>
  );

  return (
    <div className={cn("fixed inset-0 flex flex-col bg-background", importOpen ? "z-30" : "z-[60]")} role="dialog" aria-modal="true" aria-label="Welcome" data-testid="welcome">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
        {step === "hello" && (
          <div className="animate-rise-in flex flex-1 flex-col" data-testid="welcome-hello">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: "var(--hero-bg)" }}>
              <Sparkles className="h-8 w-8" />
            </div>
            <h1 className="mt-6 text-3xl font-bold tracking-tight">Welcome to InHabituate</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Track daily, weekly, monthly and quarterly habits and get a letter grade, like a report card for the life you want.
              Each day's grade is the share of your habits you did.
            </p>
            <label className="mt-8 block text-[13px] font-medium text-muted-foreground" htmlFor="welcome-name">
              What should we call you?
            </label>
            <Input
              id="welcome-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
              placeholder="First name (optional)"
              autoComplete="given-name"
              enterKeyHint="next"
              className="mt-1.5 h-12 rounded-2xl text-base"
              data-testid="input-welcome-name"
            />
            <div className="flex-1" />
            <Button className="mt-8 h-12 w-full rounded-2xl text-base font-semibold" onClick={saveName} data-testid="button-welcome-next">
              Get started
            </Button>
          </div>
        )}

        {step === "start" && (
          <div className="animate-rise-in flex flex-1 flex-col" data-testid="welcome-start">
            {back("hello")}
            <h1 className="text-2xl font-bold tracking-tight">{name.trim() ? `Hi ${name.trim()}! ` : ""}How would you like to start?</h1>
            <div className="mt-6 space-y-3">
              <Choice
                icon={<ClipboardList className="h-6 w-6" />}
                title="Paste my list"
                body="Already have habits written down? Paste them, grouped by area with Daily, Weekly, Monthly or Quarterly lines."
                onClick={() => {
                  setPath("import");
                  setImportOpen(true);
                }}
                testId="welcome-import"
              />
              <Choice
                icon={<Wand2 className="h-6 w-6" />}
                title="Pick from ideas"
                body="Choose a few life areas, then tap the habits you want."
                onClick={() => {
                  setPath("pick");
                  setStep("areas");
                }}
                testId="welcome-pick"
              />
              <Choice
                icon={<ListChecks className="h-6 w-6" />}
                title="Start empty"
                body="Add habits yourself with the + button."
                onClick={() => {
                  setPath("empty");
                  setStep("areas");
                }}
                testId="welcome-empty"
              />
            </div>
          </div>
        )}

        {step === "areas" && (
          <div className="animate-rise-in flex flex-1 flex-col" data-testid="welcome-areas">
            {back("start")}
            <h1 className="text-2xl font-bold tracking-tight">What matters to you?</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">Life areas group your habits and get their own grade. Pick any, or skip; you can change them in Settings.</p>
            <div className="mt-5 space-y-2">
              {STARTER_AREAS.map((a) => {
                const on = areas.has(a.name);
                return (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => toggle(areas, a.name, setAreas)}
                    aria-pressed={on}
                    className={cn("pressable flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-left ring-1", on ? "ring-2 ring-primary" : "ring-border")}
                    data-testid={`welcome-area-${a.name}`}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${a.color}22` }}>{a.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{a.name}</span>
                      <span className="block text-xs text-muted-foreground">{a.description}</span>
                    </span>
                    <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30")}>
                      {on && <Check className="h-4 w-4" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex-1" />
            <Button
              className="mt-6 h-12 w-full rounded-2xl text-base font-semibold"
              disabled={saving}
              onClick={() => (path === "pick" ? setStep("habits") : addChosen("tour"))}
              data-testid="button-welcome-areas-next"
            >
              {areas.size ? "Continue" : "Skip"}
            </Button>
          </div>
        )}

        {step === "habits" && (
          <div className="animate-rise-in flex flex-1 flex-col" data-testid="welcome-habits">
            {back("areas")}
            <h1 className="text-2xl font-bold tracking-tight">Pick a few habits</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">Start small: three to five daily habits is plenty. You can add more anytime.</p>
            <div className="mt-5 space-y-5">
              {(areas.size ? STARTER_AREAS.filter((a) => areas.has(a.name)) : STARTER_AREAS).map((a) => {
                const list = (areas.size ? ideas : HABIT_SUGGESTIONS.filter((s) => s.type === "daily" || s.type === "weekly")).filter((s) => s.category === a.name);
                if (!list.length) return null;
                return (
                  <div key={a.name}>
                    <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {a.emoji} {a.name}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {list.map((s) => {
                        const on = picked.has(s.title);
                        return (
                          <button
                            key={s.title}
                            type="button"
                            onClick={() => toggle(picked, s.title, setPicked)}
                            aria-pressed={on}
                            className={cn("pressable inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium ring-1", on ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border")}
                            data-testid="welcome-idea"
                          >
                            <span>{s.emoji}</span>
                            {s.title}
                            {s.type === "weekly" && <span className={cn("text-[11px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>weekly</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex-1" />
            <Button className="mt-6 h-12 w-full rounded-2xl text-base font-semibold" disabled={saving} onClick={() => addChosen("tour")} data-testid="button-welcome-habits-next">
              {saving ? "Adding…" : picked.size ? `Add ${picked.size} habit${picked.size === 1 ? "" : "s"}` : "Skip for now"}
            </Button>
          </div>
        )}

        {step === "tour" && (
          <div className="animate-rise-in flex flex-1 flex-col" data-testid="welcome-tour">
            <p className="text-[13px] font-medium text-muted-foreground">
              {habits.length > 0 ? `You're set up with ${habits.length} habit${habits.length === 1 ? "" : "s"}. ` : ""}A few quick tips
            </p>
            <div key={tourIndex} className="animate-rise-in mt-6 flex flex-1 flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">{TOUR[tourIndex].icon}</div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight" data-testid="text-tour-title">{TOUR[tourIndex].title}</h1>
              <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-muted-foreground">{TOUR[tourIndex].body}</p>
            </div>
            <div className="mb-5 flex justify-center gap-1.5">
              {TOUR.map((_, i) => (
                <span key={i} className={cn("h-1.5 rounded-full transition-all", i === tourIndex ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/25")} />
              ))}
            </div>
            <Button
              className="h-12 w-full rounded-2xl text-base font-semibold"
              onClick={() => (tourIndex < TOUR.length - 1 ? setTourIndex(tourIndex + 1) : finish())}
              data-testid="button-tour-next"
            >
              {tourIndex < TOUR.length - 1 ? "Next" : "Let's go"}
            </Button>
            {tourIndex < TOUR.length - 1 && (
              <button type="button" onClick={finish} className="pressable mt-2 py-2 text-sm font-medium text-muted-foreground" data-testid="button-tour-skip">
                Skip tips
              </button>
            )}
          </div>
        )}
      </div>

      <ImportSheet
        open={importOpen}
        onOpenChange={setImportOpen}
      />
    </div>
  );
}

function Choice({ icon, title, body, onClick, testId }: { icon: React.ReactNode; title: string; body: string; onClick: () => void; testId: string }) {
  return (
    <button type="button" onClick={onClick} className="pressable flex w-full items-start gap-3.5 rounded-2xl bg-card p-4 text-left shadow-sm ring-1 ring-border" data-testid={testId}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{body}</span>
      </span>
    </button>
  );
}

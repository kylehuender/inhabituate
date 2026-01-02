import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Calendar, Target, TrendingUp, ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

interface OnboardingOverlayProps {
  open: boolean;
  onComplete: () => void;
  onCreateHabit: () => void;
  userName?: string;
}

const steps = [
  {
    id: "welcome",
    title: "Welcome to InHabituate",
    description: "Build lasting habits with our grade-based tracking system. We'll help you stay consistent and motivated.",
    icon: Sparkles,
  },
  {
    id: "types",
    title: "Track Any Type of Habit",
    description: "Whether it's something you do every day, once a week, or monthly – we've got you covered.",
    features: [
      { icon: Calendar, label: "Daily", description: "Track habits you want to do every single day" },
      { icon: Target, label: "Weekly", description: "For habits you aim to complete each week" },
      { icon: TrendingUp, label: "Monthly", description: "Perfect for monthly goals and reviews" },
    ],
  },
  {
    id: "grading",
    title: "See Your Progress as Grades",
    description: "Get letter grades (A+ to F) based on your completion rate. It's like a report card for your life!",
    grades: ["A+", "A", "B+", "B", "C", "D", "F"],
  },
  {
    id: "create",
    title: "Create Your First Habit",
    description: "Ready to start? Let's create your first habit and begin your journey to better consistency.",
    icon: CheckCircle2,
  },
];

export function OnboardingOverlay({ open, onComplete, onCreateHabit, userName }: OnboardingOverlayProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const completeOnboardingMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("PATCH", "/api/auth/profile", { hasCompletedOnboarding: true });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    },
  });

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleSkip = () => {
    completeOnboardingMutation.mutate();
    onComplete();
  };

  const handleCreateHabit = () => {
    completeOnboardingMutation.mutate();
    onComplete();
    onCreateHabit();
  };

  const step = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">
              Step {currentStep + 1} of {steps.length}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSkip}
              className="text-xs text-muted-foreground"
              data-testid="button-skip-onboarding"
            >
              Skip for now
            </Button>
          </div>
          <Progress value={progress} className="h-1 mb-4" />
          <DialogTitle className="text-xl flex items-center gap-2">
            {step.icon && <step.icon className="h-5 w-5 text-primary" />}
            {step.id === "welcome" && userName
              ? `Welcome, ${userName}!`
              : step.title}
          </DialogTitle>
          <DialogDescription className="text-sm">
            {step.description}
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {step.id === "types" && step.features && (
            <div className="space-y-3">
              {step.features.map((feature) => (
                <div
                  key={feature.label}
                  className="flex items-start gap-3 p-3 rounded-md bg-muted/50"
                >
                  <feature.icon className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-sm">{feature.label}</p>
                    <p className="text-xs text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step.id === "grading" && step.grades && (
            <div className="flex justify-center gap-2 flex-wrap">
              {step.grades.map((grade, index) => (
                <div
                  key={grade}
                  className="w-10 h-10 rounded-md flex items-center justify-center text-sm font-bold"
                  style={{
                    backgroundColor: `hsl(${120 - index * 20}, 60%, ${85 - index * 5}%)`,
                    color: `hsl(${120 - index * 20}, 70%, 25%)`,
                  }}
                >
                  {grade}
                </div>
              ))}
            </div>
          )}

          {step.id === "create" && (
            <div className="flex flex-col items-center text-center py-4">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <CheckCircle2 className="h-8 w-8 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground">
                Start with something simple – like drinking water or taking a short walk.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          {currentStep < steps.length - 1 ? (
            <Button
              onClick={handleNext}
              className="w-full sm:w-auto"
              data-testid="button-onboarding-next"
            >
              Continue
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleCreateHabit}
              className="w-full sm:w-auto"
              data-testid="button-create-first-habit"
            >
              Create My First Habit
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

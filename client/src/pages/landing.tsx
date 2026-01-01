import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { CheckCircle2, BarChart3, Calendar, Target } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">Habit Tracker</h1>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild data-testid="button-login">
              <a href="/api/login">Log In</a>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="py-20 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-4xl md:text-5xl font-bold mb-6">
              Track Your Habits,<br />
              <span className="text-primary">Earn Your Grade</span>
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              Build lasting habits with our grade-based tracking system. 
              Monitor your daily, weekly, and monthly habits to maintain a strong performance grade.
            </p>
            <Button size="lg" asChild data-testid="button-get-started">
              <a href="/api/login">Get Started Free</a>
            </Button>
          </div>
        </section>

        <section className="py-16 px-6 bg-muted/50">
          <div className="max-w-6xl mx-auto">
            <h3 className="text-2xl font-bold text-center mb-12">How It Works</h3>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card>
                <CardHeader>
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <Target className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-lg">Create Habits</CardTitle>
                  <CardDescription>
                    Set up daily, weekly, or monthly habits you want to track
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <CheckCircle2 className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-lg">Check Off Progress</CardTitle>
                  <CardDescription>
                    Mark habits complete as you accomplish them each day
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <BarChart3 className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-lg">Earn Grades</CardTitle>
                  <CardDescription>
                    Get performance grades from A+ to F based on completion rates
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                    <Calendar className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-lg">Track Over Time</CardTitle>
                  <CardDescription>
                    View your progress across days, weeks, and months
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>

        <section className="py-16 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h3 className="text-2xl font-bold mb-4">Grading Scale</h3>
            <p className="text-muted-foreground mb-8">
              Your habits are graded based on your completion percentage
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">A+</div>
                <div className="text-sm text-muted-foreground">97%+</div>
              </div>
              <div className="p-4 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">B+</div>
                <div className="text-sm text-muted-foreground">87%+</div>
              </div>
              <div className="p-4 rounded-lg bg-yellow-100 dark:bg-yellow-900/30">
                <div className="text-3xl font-bold text-yellow-600 dark:text-yellow-400">C+</div>
                <div className="text-sm text-muted-foreground">77%+</div>
              </div>
              <div className="p-4 rounded-lg bg-red-100 dark:bg-red-900/30">
                <div className="text-3xl font-bold text-red-600 dark:text-red-400">F</div>
                <div className="text-sm text-muted-foreground">&lt;60%</div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 px-6 bg-muted/50">
          <div className="max-w-4xl mx-auto text-center">
            <h3 className="text-2xl font-bold mb-4">Ready to Start?</h3>
            <p className="text-muted-foreground mb-8">
              Join now and start building better habits today.
            </p>
            <Button size="lg" asChild>
              <a href="/api/login">Create Your Account</a>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t py-8 px-6">
        <div className="max-w-7xl mx-auto text-center text-sm text-muted-foreground">
          <p>Habit Tracker - Build better habits, one day at a time.</p>
        </div>
      </footer>
    </div>
  );
}

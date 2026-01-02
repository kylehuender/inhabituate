import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, BarChart3, Calendar, Target, Loader2 } from "lucide-react";
import { SiReplit } from "react-icons/si";
import inhabitLogo from "@assets/InHabituate_Logo_1767385478384.png";
import inhabitLogoInvert from "@assets/InHabituate_Logo_(Inverted)_1767385455689.png";

export default function LandingPage() {
  const { toast } = useToast();
  const { login, register, isLoggingIn, isRegistering, loginError, registerError } = useAuth();
  const { theme } = useTheme();
  const [effectiveTheme, setEffectiveTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    if (theme === "system") {
      const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      setEffectiveTheme(isDark ? "dark" : "light");
      
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = (e: MediaQueryListEvent) => setEffectiveTheme(e.matches ? "dark" : "light");
      mediaQuery.addEventListener("change", handler);
      return () => mediaQuery.removeEventListener("change", handler);
    } else {
      setEffectiveTheme(theme);
    }
  }, [theme]);

  const currentLogo = effectiveTheme === "dark" ? inhabitLogoInvert : inhabitLogo;

  useEffect(() => {
    if (loginError) {
      toast({
        title: "Login failed",
        description: loginError.message,
        variant: "destructive",
      });
    }
  }, [loginError, toast]);

  useEffect(() => {
    if (registerError) {
      toast({
        title: "Registration failed",
        description: registerError.message,
        variant: "destructive",
      });
    }
  }, [registerError, toast]);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerFirstName, setRegisterFirstName] = useState("");
  const [registerLastName, setRegisterLastName] = useState("");

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    login({ email: loginEmail, password: loginPassword });
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    register({
      email: registerEmail,
      password: registerPassword,
      firstName: registerFirstName || undefined,
      lastName: registerLastName || undefined,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <img src={currentLogo} alt="InHabituate" className="h-8 object-contain" />
          <ThemeToggle />
        </div>
      </header>

      <main>
        <section className="py-16 px-6">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-4xl md:text-5xl font-bold mb-6">
                Track Your Habits,<br />
                <span className="text-primary">Earn Your Grade</span>
              </h2>
              <p className="text-lg text-muted-foreground mb-8">
                Build lasting habits with our grade-based tracking system. 
                Monitor your daily, weekly, and monthly habits to maintain a strong performance grade.
              </p>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-primary" />
                  <span>Daily, Weekly, Monthly tracking</span>
                </div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  <span>Performance grades A+ to F</span>
                </div>
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-primary" />
                  <span>Organize with categories</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  <span>Historical progress view</span>
                </div>
              </div>
            </div>

            <Card className="w-full max-w-md mx-auto">
              <CardHeader className="text-center">
                <CardTitle>Get Started</CardTitle>
                <CardDescription>Sign in or create an account to start tracking</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button variant="outline" className="w-full" asChild data-testid="button-replit-login">
                  <a href="/api/login">
                    <SiReplit className="h-4 w-4 mr-2" />
                    Continue with Replit
                  </a>
                </Button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">Or</span>
                  </div>
                </div>

                <Tabs defaultValue="login" className="w-full">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="login" data-testid="tab-login">Log In</TabsTrigger>
                    <TabsTrigger value="register" data-testid="tab-register">Sign Up</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="login">
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="login-email">Email</Label>
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@example.com"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          required
                          data-testid="input-login-email"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="login-password">Password</Label>
                        <Input
                          id="login-password"
                          type="password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                          data-testid="input-login-password"
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={isLoggingIn} data-testid="button-login">
                        {isLoggingIn && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Log In
                      </Button>
                    </form>
                  </TabsContent>
                  
                  <TabsContent value="register">
                    <form onSubmit={handleRegister} className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="register-first-name">First Name</Label>
                          <Input
                            id="register-first-name"
                            placeholder="John"
                            value={registerFirstName}
                            onChange={(e) => setRegisterFirstName(e.target.value)}
                            data-testid="input-register-first-name"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="register-last-name">Last Name</Label>
                          <Input
                            id="register-last-name"
                            placeholder="Doe"
                            value={registerLastName}
                            onChange={(e) => setRegisterLastName(e.target.value)}
                            data-testid="input-register-last-name"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="register-email">Email</Label>
                        <Input
                          id="register-email"
                          type="email"
                          placeholder="you@example.com"
                          value={registerEmail}
                          onChange={(e) => setRegisterEmail(e.target.value)}
                          required
                          data-testid="input-register-email"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="register-password">Password</Label>
                        <Input
                          id="register-password"
                          type="password"
                          placeholder="At least 6 characters"
                          value={registerPassword}
                          onChange={(e) => setRegisterPassword(e.target.value)}
                          required
                          data-testid="input-register-password"
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={isRegistering} data-testid="button-register">
                        {isRegistering && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Create Account
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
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
      </main>

      <footer className="border-t py-8 px-6">
        <div className="max-w-7xl mx-auto text-center text-muted-foreground">
          <p className="text-sm mb-2">InHabituate - Build better habits, one day at a time.</p>
          <p className="text-xs">©2025-2026 InHabituate, LLC. All Rights Reserved.</p>
        </div>
      </footer>
    </div>
  );
}

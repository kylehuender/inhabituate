import { Link, useLocation } from "wouter";
import { Home, Calendar, CalendarDays, CalendarRange, Settings, LogOut } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import { CircularGradeChart } from "@/components/circular-grade-chart";
import { useEffect, useState } from "react";
import inhabitLogo from "@assets/InHabituate_Logo_1767385478384.png";
import inhabitLogoInvert from "@assets/InHabituate_Logo_(Inverted)_1767385455689.png";

const menuItems = [
  { title: "Overview", url: "/", icon: Home },
  { title: "Daily Habits", url: "/daily", icon: Calendar },
  { title: "Weekly Habits", url: "/weekly", icon: CalendarDays },
  { title: "Monthly Habits", url: "/monthly", icon: CalendarRange },
  { title: "Settings", url: "/settings", icon: Settings },
];

interface AppSidebarProps {
  overallPercentage?: number;
}

export function AppSidebar({ overallPercentage = 0 }: AppSidebarProps) {
  const [location] = useLocation();
  const { user, logout, isLoggingOut } = useAuth();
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

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex flex-col items-center gap-2">
          <img src={currentLogo} alt="InHabituate" className="w-full max-w-[180px] object-contain mb-[25px]" />
          <p className="text-sm text-muted-foreground">Overall Habit Grade</p>
          <CircularGradeChart percentage={overallPercentage} size={180} />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => {
                const isActive = location === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive}>
                      <Link href={item.url} data-testid={`link-${item.title.toLowerCase().replace(" ", "-")}`}>
                        <item.icon className="h-5 w-5" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4 border-t border-sidebar-border">
        {user && (
          <div className="flex items-center gap-3">
            <Avatar className="h-9 w-9">
              <AvatarImage src={user.profileImageUrl ?? undefined} alt={user.firstName ?? "User"} />
              <AvatarFallback>
                {user.firstName?.[0] ?? user.email?.[0] ?? "U"}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" data-testid="text-user-name">
                {user.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : user.email}
              </p>
              <p className="text-xs text-muted-foreground truncate" data-testid="text-user-email">
                {user.email}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => logout()}
              disabled={isLoggingOut}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

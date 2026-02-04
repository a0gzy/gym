"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { Dumbbell, BarChart3, Settings, Trophy, Activity, User } from "lucide-react";
import { cn } from "@/lib/utils";

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  // Don't show on login page
  if (pathname === "/login") return null;

  const navItems = [
    { href: "/", label: "Тренировка", icon: Dumbbell },
    { href: "/feed", label: "Лента", icon: Activity },
    { href: user ? `/profile/${user.uid}` : "/login", label: "Профиль", icon: User },
    { href: "/community", label: "Рейтинг", icon: Trophy },
    { href: "/settings", label: "Настройки", icon: Settings },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-background border-t h-16 pb-safe">
      <div className="flex justify-around items-center h-full">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center justify-center w-full h-full space-y-1",
                isActive ? "text-primary" : "text-muted-foreground hover:text-primary/80"
              )}
            >
              <Icon className="w-6 h-6" />
              <span className="text-[10px] font-medium">{label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { useTheme } from "@/components/common/ThemeProvider";
import Image from "next/image";
import Link from "next/link";
import { Sun, Moon, Menu, ChevronDown, User as UserIcon, LogOut } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function Navbar() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const { user, isAuthenticated, logout } = useAuthStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    if (isProfileOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isProfileOpen]);

  if (!mounted) return null;

  const logoSrc = theme === "light" ? "/LogoWhite.png" : "/LogoDark.png";
  
  // Get initials or default to generic icon
  const getInitials = () => {
    if (user?.firstName && user?.lastName) {
      return `${user.firstName[0]}${user.lastName[0]}`;
    }
    return "US";
  };

  return (
    <nav className="w-full flex-shrink-0 border-b border-[var(--border)] bg-background/80 backdrop-blur-md z-50">
      <div className="flex h-16 items-center justify-between px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button className="lg:hidden p-2 -ml-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <Menu className="h-5 w-5" />
          </button>
          <div className="relative h-8 w-32 hidden sm:block">
            <Image
              src={logoSrc}
              alt="VIGILANT"
              className="object-contain object-left"
              fill  
              priority
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="group flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-background hover:bg-[var(--bg-hover)] transition-all shadow-sm"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" />
            )}
          </button>

          {/* User Profile Dropdown */}
          {isAuthenticated && (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full border border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-hover)] transition-all"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user?.avatarUrl || undefined} alt={user?.firstName || "User"} />
                  <AvatarFallback className="text-[10px] sm:text-xs tracking-wider">{getInitials()}</AvatarFallback>
                </Avatar>
                <div className="hidden md:flex flex-col items-start mr-1">
                  <span className="text-sm font-medium text-[var(--text-primary)] leading-tight">
                    {user?.firstName ? `${user.firstName} ${user.lastName}` : "User"}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)] uppercase tracking-wider">
                    {user?.role || "GUEST"}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>

              {/* Dropdown List */}
              {isProfileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] shadow-lg focus:outline-none animate-in fade-in slide-in-from-top-2 duration-200 z-50">
                  <div className="px-4 py-3 border-b border-[var(--border)]">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {user?.firstName ? `${user.firstName} ${user.lastName}` : "User"}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {user?.email || "No email available"}
                    </p>
                  </div>
                  
                  <div className="py-1">
                    <Link
                      href="/profile"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center px-4 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <UserIcon className="mr-3 h-4 w-4 text-[var(--text-secondary)]" />
                      My Profile
                    </Link>
                  </div>
                  
                  <div className="border-t border-[var(--border)] py-1">
                    <button
                      onClick={() => {
                        setIsProfileOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center px-4 py-2 text-sm text-[var(--color-status-error)] hover:bg-red-500/10 cursor-pointer"
                    >
                      <LogOut className="mr-3 h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
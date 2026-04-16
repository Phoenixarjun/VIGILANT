"use client";

import { useTheme } from "next-themes";
import Image from "next/image";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";

export function Navbar() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const logoSrc = theme === "light" ? "/LogoWhite.png" : "/LogoDark.png";

  return (
    <nav className="w-full flex-shrink-0 border-b border-[var(--border)] bg-[var(--bg-surface)]">
      <div className="flex h-16 items-center justify-between px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="relative h-8 w-32">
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
            className="group flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] transition-all shadow-sm"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" />
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}
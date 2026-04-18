"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

type Theme = "dark" | "light" | "system" | string;

type ThemeProviderProps = {
  children: ReactNode;
  defaultTheme?: Theme;
  attribute?: "class" | "data-theme";
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
};

const ThemeContext = createContext<{
  theme: string | undefined;
  setTheme: (theme: string) => void;
}>({
  theme: "dark",
  setTheme: () => null,
});

export function ThemeProvider({ 
  children, 
  defaultTheme = "dark", 
  attribute = "data-theme" 
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<string>(defaultTheme);

  // Initialize theme securely on client
  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem("theme");
      if (storedTheme) {
        setThemeInternal(storedTheme);
      } else {
        setThemeInternal(defaultTheme);
      }
    } catch {
      setThemeInternal(defaultTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setThemeInternal = (newTheme: string) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem("theme", newTheme);
    } catch {}

    if (attribute === "class") {
      if (newTheme === "dark") {
        document.documentElement.classList.add("dark");
        document.documentElement.classList.remove("light");
      } else {
        document.documentElement.classList.add("light");
        document.documentElement.classList.remove("dark");
      }
    } else {
      document.documentElement.setAttribute(attribute, newTheme);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme: setThemeInternal }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
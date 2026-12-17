import React, { createContext, useContext, useEffect, useState } from "react";

import type { ReactNode } from "react";

import { lightColors, darkColors } from "../theme/colors";
import type { ThemeColors } from "../theme/colors";

import {
  getAppPreferences,
  saveThemePreference,
} from "../services/preferenceService";

type ThemeContextType = {
  isDark: boolean;
  colors: ThemeColors;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

type ThemeProviderProps = {
  children: ReactNode;
};

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [isDark, setIsDark] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    async function loadTheme() {
      try {
        const preferences = await getAppPreferences();
        setIsDark(preferences.isDark);
      } catch (error) {
        console.error("Unable to load theme preference:", error);
      } finally {
        setIsLoaded(true);
      }
    }

    loadTheme();
  }, []);

  useEffect(() => {
    if (!isLoaded) return;

    saveThemePreference(isDark).catch((error) => {
      console.error("Unable to save theme preference:", error);
    });
  }, [isDark, isLoaded]);

  const toggleTheme = () => {
    setIsDark((previous) => !previous);
  };

  const colors = isDark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ isDark, colors, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }

  return context;
}

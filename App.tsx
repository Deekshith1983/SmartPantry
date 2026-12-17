import "react-native-gesture-handler";

import React, { useEffect } from "react";

import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
} from "@react-navigation/native";

import { StatusBar } from "expo-status-bar";

import { SafeAreaProvider } from "react-native-safe-area-context";

import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";

import { ThemeProvider, useTheme } from "./app/context/ThemeContext";

import RootNavigator from "./app/navigation/RootNavigator";

import AppLockGate from "./app/components/security/AppLockGate";

import { initializeDatabase } from "./app/database/migrations";

import { getAppPreferences } from "./app/services/preferenceService";

import { scheduleExpiryNotifications } from "./app/services/notificationService";

function AppContent() {
  const db = useSQLiteContext();
  const { isDark, colors } = useTheme();

  useEffect(() => {
    async function initializeReminders() {
      try {
        const preferences = await getAppPreferences();

        await scheduleExpiryNotifications(
          db,
          preferences.expiryRemindersEnabled,
          preferences.expiryReminderDays,
        );
      } catch (error) {
        console.error("Expiry reminder initialization failed:", error);

        if (error instanceof Error) {
          console.error("Error message:", error.message);
          console.error("Error stack:", error.stack);
        } else {
          console.error("Error details:", JSON.stringify(error));
        }
      }
    }

    initializeReminders();
  }, [db]);

  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.primary,
    },
  };

  return (
    <NavigationContainer theme={navigationTheme}>
      <StatusBar style={isDark ? "light" : "dark"} />

      <AppLockGate>
        <RootNavigator />
      </AppLockGate>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SQLiteProvider
          databaseName="smart-pantry.db"
          onInit={initializeDatabase}
        >
          <AppContent />
        </SQLiteProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

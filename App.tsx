import "react-native-gesture-handler";

import React from "react";

import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
} from "@react-navigation/native";

import { StatusBar } from "expo-status-bar";

import { SafeAreaProvider } from "react-native-safe-area-context";

import { SQLiteProvider } from "expo-sqlite";

import { ThemeProvider, useTheme } from "./app/context/ThemeContext";

import RootNavigator from "./app/navigation/RootNavigator";

import { initializeDatabase } from "./app/database/migrations";

function AppContent() {
  const { isDark, colors } = useTheme();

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
      <RootNavigator />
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

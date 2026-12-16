import React from "react";

import { createDrawerNavigator } from "@react-navigation/drawer";

import type { DrawerParamList } from "./types";

import TabNavigator from "./TabNavigator";
import SettingsScreen from "../screens/Settings/SettingsScreen";

import { useTheme } from "../context/ThemeContext";

const Drawer = createDrawerNavigator<DrawerParamList>();

export default function DrawerNavigator() {
  const { colors } = useTheme();

  return (
    <Drawer.Navigator
      initialRouteName="PantryTabs"
      screenOptions={{
        headerShown: true,
        headerTitle: "Smart Pantry",
        headerStyle: {
          backgroundColor: colors.surface,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: "700",
        },
        drawerStyle: {
          backgroundColor: colors.surface,
          width: 280,
        },
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.muted,
        drawerActiveBackgroundColor: colors.background,
        sceneStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Drawer.Screen
        name="PantryTabs"
        component={TabNavigator}
        options={{
          title: "Home",
          drawerLabel: "Home",
        }}
      />

      <Drawer.Screen name="Settings" component={SettingsScreen} />
    </Drawer.Navigator>
  );
}

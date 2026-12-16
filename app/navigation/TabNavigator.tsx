import React from "react";

import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";

import type { TabParamList } from "./types";
import { useTheme } from "../context/ThemeContext";

import DashboardScreen from "../screens/Dashboard/DashboardScreen";
import PantryScreen from "../screens/Pantry/PantryScreen";
import ShoppingScreen from "../screens/Shopping/ShoppingScreen";
import StatisticsScreen from "../screens/Statistics/StatisticsScreen";

const Tab = createBottomTabNavigator<TabParamList>();

const tabIcons = {
  Dashboard: "home-outline",
  Pantry: "archive-outline",
  Shopping: "cart-outline",
  Statistics: "bar-chart-outline",
} as const;

export default function TabNavigator() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      screenOptions={({ route }) => ({
        headerShown: false,

        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,

        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },

        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },

        tabBarIcon: ({ color, size }) => (
          <Ionicons name={tabIcons[route.name]} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />

      <Tab.Screen name="Pantry" component={PantryScreen} />

      <Tab.Screen name="Shopping" component={ShoppingScreen} />

      <Tab.Screen name="Statistics" component={StatisticsScreen} />
    </Tab.Navigator>
  );
}

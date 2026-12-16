import React from "react";

import { createNativeStackNavigator } from "@react-navigation/native-stack";

import type { RootStackParamList } from "./types";

import DrawerNavigator from "./DrawerNavigator";
import AddGroceryScreen from "../screens/GroceryForm/AddGroceryScreen";

import { useTheme } from "../context/ThemeContext";
import ShoppingListDetailScreen from "../screens/Shopping/ShoppingListDetailScreen";

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  const { colors } = useTheme();

  return (
    <Stack.Navigator
      initialRouteName="Main"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.surface,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: "700",
        },
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen
        name="Main"
        component={DrawerNavigator}
        options={{
          headerShown: false,
        }}
      />

      <Stack.Screen
        name="AddGrocery"
        component={AddGroceryScreen}
        options={{
          title: "Add Grocery",
        }}
      />
      <Stack.Screen
        name="ShoppingListDetail"
        component={ShoppingListDetailScreen}
        options={({ route }) => ({
          title: route.params.listName,
        })}
      />
    </Stack.Navigator>
  );
}

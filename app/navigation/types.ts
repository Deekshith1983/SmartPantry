import type { NavigatorScreenParams } from "@react-navigation/native";

export type TabParamList = {
  Dashboard: undefined;
  Pantry: undefined;
  Shopping: undefined;
  Statistics: undefined;
};

export type DrawerParamList = {
  PantryTabs: NavigatorScreenParams<TabParamList> | undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Main: NavigatorScreenParams<DrawerParamList> | undefined;
  AddGrocery: { itemId?: number } | undefined;
  ShoppingListDetail: { listId: number; listName: string };
};

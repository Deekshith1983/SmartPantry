export type ShoppingList = {
  id: number;
  name: string;
  created_at: string;
};

export type ShoppingListItem = {
  id: number;
  list_id: number;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  is_purchased: number;
  pantry_item_id: number | null;
};

export type CreateShoppingList = {
  name: string;
};

export type CreateShoppingListItem = {
  list_id: number;
  name: string;
  quantity: number;
  unit: string;
  category: string;
};

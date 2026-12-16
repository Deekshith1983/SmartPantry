export type PantryItemStatus = "active" | "consumed" | "wasted";

export type PantryItem = {
  id: number;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  purchase_date: string;
  expiry_date: string;
  photo_uri: string | null;
  status: PantryItemStatus;
  created_at: string;
  updated_at: string;
};

export type CreatePantryItem = {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  purchase_date: string;
  expiry_date: string;
  photo_uri?: string | null;
};

export type UpdatePantryItem = Partial<CreatePantryItem> & {
  status?: PantryItemStatus;
};

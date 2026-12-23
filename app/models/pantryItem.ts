export type PantryItemStatus = "active" | "consumed" | "wasted";

export type Product = {
  id: number;
  name: string;
  normalized_name: string;
  category: string;
  normalized_category: string;
  /** Package type used for counting (e.g. "pack", "bottle", "pcs"). */
  default_unit: string;
  normalized_unit: string;
  /** Net weight or volume of ONE package (e.g. 35). Never modified by pack count. */
  net_weight: number | null;
  /** Measurement unit of net_weight (e.g. "g", "kg", "ml", "L"). */
  net_weight_unit: string | null;
  net_weight_key: string;
  photo_uri: string | null;
  created_at: string;
  updated_at: string;
};

export type PantryItem = {
  id: number;
  product_id: number | null;
  name: string;
  normalized_name: string | null;
  /** Whole number of packages/units available in this batch. */
  quantity: number;
  /** Package type (e.g. "pack", "bottle", "pcs", "box", "bag"). */
  unit: string;
  category: string;
  purchase_date: string;
  expiry_date: string;
  batch_code: string | null;
  /** Legacy/product metadata: net weight of ONE pack (e.g. 35). */
  net_weight: number | null;
  /** Measurement unit of net_weight (e.g. "g", "kg", "ml", "L"). */
  net_weight_unit: string | null;
  package_quantity: number | null;
  photo_uri: string | null;
  status: PantryItemStatus;
  created_at: string;
  updated_at: string;
};

export type CreatePantryItem = {
  name: string;
  /** Whole number of packages/units to add (integer >= 1). */
  quantity: number;
  /** Package type (e.g. "pack", "bottle", "pcs", "box", "bag"). */
  unit: string;
  category: string;
  purchase_date: string;
  expiry_date: string;
  batch_code?: string | null;
  /** Optional net weight/volume per pack (e.g. 35 for "35 g"). */
  net_weight?: number | null;
  /** Optional measurement unit for net_weight (e.g. "g", "kg", "ml", "L"). */
  net_weight_unit?: string | null;
  photo_uri?: string | null;
  note?: string | null;
};

export type UpdatePantryItem = Partial<
  Omit<CreatePantryItem, "note">
> & {
  status?: PantryItemStatus;
};

export type InventoryTransactionType =
  | "opening_stock"
  | "addition"
  | "increment"
  | "decrement"
  | "consumption"
  | "waste"
  | "adjustment"
  | "removal";

export type InventoryTransaction = {
  id: number;
  product_id: number | null;
  pantry_item_id: number | null;
  item_name: string;
  category: string;
  /** Whole number of packages affected by this transaction. */
  quantity: number;
  /** Package type (e.g. "pack", "bottle", "pcs"). */
  unit: string;
  net_weight: number | null;
  net_weight_unit: string | null;
  purchase_date: string;
  expiry_date: string;
  batch_code: string | null;
  note: string | null;
  transaction_type: InventoryTransactionType;
  occurred_at: string;
};

export type AggregatedPantryRow = {
  product_id: number;
  name: string;
  category: string;
  unit: string;
  net_weight: number | null;
  net_weight_unit: string | null;
  total_quantity: number;
  batch_count: number;
  earliest_expiry_date: string;
  latest_added_at: string;
  earliest_purchase_date: string;
  photo_uri: string | null;
};

export type AggregatedPantryGroup = AggregatedPantryRow & {
  batches: PantryItem[];
};

export type UnitQuantity = {
  unit: string;
  quantity: number;
};

export type CategoryUnitQuantity = {
  category: string;
  unit: string;
  quantity: number;
};

export type CategoryPackSummary = {
  category: string;
  totalPacks: number;
  byUnit: UnitQuantity[];
};

export type PantryInventoryStatistics = {
  activeBatches: number;
  availableProducts: number;
  packsAdded: number;
  packsConsumed: number;
  packsWasted: number;
  packsRemaining: number;
  packsRemoved: number;
  packsExpiringSoon: number;
  packsExpired: number;
  available: UnitQuantity[];
  consumed: UnitQuantity[];
  wasted: UnitQuantity[];
  removed: UnitQuantity[];
  byCategory: CategoryUnitQuantity[];
  categorySummaries: CategoryPackSummary[];
  expiringSoon: UnitQuantity[];
  expired: UnitQuantity[];
};

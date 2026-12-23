import type { SQLiteDatabase } from "expo-sqlite";

import type {
  AggregatedPantryGroup,
  AggregatedPantryRow,
  CategoryPackSummary,
  CategoryUnitQuantity,
  CreatePantryItem,
  InventoryTransaction,
  InventoryTransactionType,
  PantryInventoryStatistics,
  PantryItem,
  PantryItemStatus,
  Product,
  UnitQuantity,
  UpdatePantryItem,
} from "../models/pantryItem";
import {
  buildNetWeightKey,
  normalizeBatchCode,
  normalizeDisplayText,
  normalizeKeyPart,
  normalizeNetWeightUnit,
  normalizePackageUnit,
  roundQuantity,
} from "../utils/inventoryUtils";
import { notifyPantryChanged } from "../utils/pantryEvents";

type QuantityAction =
  | "increment"
  | "decrement"
  | "consumption"
  | "waste"
  | "removal";

export type AddPantryItemResult = {
  id: number;
  productId: number;
  merged: boolean;
  totalQuantity: number;
  photoAttached: boolean;
};

export type MatchingBatchLookup = {
  name: string;
  category: string;
  unit: string;
  net_weight?: number | null;
  net_weight_unit?: string | null;
  expiry_date: string;
  batch_code?: string | null;
};

function assertPositiveWholePacks(quantity: number) {
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Quantity must be a positive whole number of packages.");
  }
}

function normalizeNetWeightInput(
  weight?: number | null,
  unit?: string | null,
): { netWeight: number | null; netWeightUnit: string | null; netWeightKey: string } {
  if (
    weight === undefined ||
    weight === null ||
    !Number.isFinite(weight) ||
    weight <= 0
  ) {
    return { netWeight: null, netWeightUnit: null, netWeightKey: "" };
  }

  const normalizedUnit = normalizeNetWeightUnit(unit);
  if (!normalizedUnit) {
    return { netWeight: null, netWeightUnit: null, netWeightKey: "" };
  }

  const roundedWeight = roundQuantity(weight);
  return {
    netWeight: roundedWeight,
    netWeightUnit: normalizedUnit,
    netWeightKey: buildNetWeightKey(roundedWeight, normalizedUnit),
  };
}

async function resolveOrCreateProduct(
  db: SQLiteDatabase,
  input: {
    name: string;
    category: string;
    unit: string;
    net_weight?: number | null;
    net_weight_unit?: string | null;
    photo_uri?: string | null;
  },
  now: string,
): Promise<Product> {
  const displayName = normalizeDisplayText(input.name);
  const normalizedName = normalizeKeyPart(displayName);
  const displayCategory = normalizeDisplayText(input.category);
  const normalizedCategory = normalizeKeyPart(displayCategory);
  const packageUnit = normalizePackageUnit(input.unit);
  const normalizedUnit = normalizeKeyPart(packageUnit);
  const { netWeight, netWeightUnit, netWeightKey } = normalizeNetWeightInput(
    input.net_weight,
    input.net_weight_unit,
  );

  if (!normalizedName || !normalizedCategory || !normalizedUnit) {
    throw new Error("Product name, category, and package type are required.");
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO products (
      name,
      normalized_name,
      category,
      normalized_category,
      default_unit,
      normalized_unit,
      net_weight,
      net_weight_unit,
      net_weight_key,
      photo_uri,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      displayName,
      normalizedName,
      displayCategory,
      normalizedCategory,
      packageUnit,
      normalizedUnit,
      netWeight,
      netWeightUnit,
      netWeightKey,
      input.photo_uri ?? null,
      now,
      now,
    ],
  );

  const product = await db.getFirstAsync<Product>(
    `SELECT * FROM products
     WHERE normalized_name = ?
       AND normalized_category = ?
       AND normalized_unit = ?
       AND net_weight_key = ?`,
    [normalizedName, normalizedCategory, normalizedUnit, netWeightKey],
  );

  if (!product) {
    throw new Error("Unable to resolve product record.");
  }

  if (!product.photo_uri && input.photo_uri) {
    await db.runAsync(
      `UPDATE products SET photo_uri = ?, updated_at = ? WHERE id = ?`,
      [input.photo_uri, now, product.id],
    );
    return { ...product, photo_uri: input.photo_uri, updated_at: now };
  }

  return product;
}

async function writeTransaction(
  db: SQLiteDatabase,
  item: Pick<
    PantryItem,
    | "id"
    | "product_id"
    | "name"
    | "category"
    | "unit"
    | "net_weight"
    | "net_weight_unit"
    | "purchase_date"
    | "expiry_date"
    | "batch_code"
  >,
  type: InventoryTransactionType,
  quantity: number,
  occurredAt = new Date().toISOString(),
  note: string | null = null,
): Promise<void> {
  assertPositiveWholePacks(quantity);

  await db.runAsync(
    `INSERT INTO inventory_transactions (
      product_id,
      pantry_item_id,
      item_name,
      category,
      quantity,
      unit,
      net_weight,
      net_weight_unit,
      purchase_date,
      expiry_date,
      batch_code,
      note,
      transaction_type,
      occurred_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.product_id,
      item.id,
      item.name,
      item.category,
      quantity,
      item.unit,
      item.net_weight ?? null,
      item.net_weight_unit ?? null,
      item.purchase_date,
      item.expiry_date,
      item.batch_code ?? null,
      note,
      type,
      occurredAt,
    ],
  );
}

/**
 * Finds an active pantry batch that matches the given packaged product identity
 * (including net weight per pack), expiry date, and optional batch code.
 */
export async function findMatchingActiveBatch(
  db: SQLiteDatabase,
  lookup: MatchingBatchLookup,
): Promise<PantryItem | null> {
  const normalizedName = normalizeKeyPart(lookup.name);
  const normalizedCategory = normalizeKeyPart(lookup.category);
  const normalizedUnit = normalizeKeyPart(normalizePackageUnit(lookup.unit));
  const { netWeightKey } = normalizeNetWeightInput(
    lookup.net_weight,
    lookup.net_weight_unit,
  );
  const normalizedBatch = normalizeKeyPart(lookup.batch_code ?? "");

  if (
    !normalizedName ||
    !normalizedCategory ||
    !normalizedUnit ||
    !lookup.expiry_date
  ) {
    return null;
  }

  return db.getFirstAsync<PantryItem>(
    `SELECT i.*
     FROM pantry_items i
     INNER JOIN products p ON p.id = i.product_id
     WHERE i.status = 'active'
       AND i.quantity > 0
       AND p.normalized_name = ?
       AND p.normalized_category = ?
       AND p.normalized_unit = ?
       AND p.net_weight_key = ?
       AND i.expiry_date = ?
       AND COALESCE(lower(trim(i.batch_code)), '') = ?
     ORDER BY i.id ASC
     LIMIT 1`,
    [
      normalizedName,
      normalizedCategory,
      normalizedUnit,
      netWeightKey,
      lookup.expiry_date,
      normalizedBatch,
    ],
  );
}

async function addPantryItemInTransaction(
  db: SQLiteDatabase,
  item: CreatePantryItem,
): Promise<AddPantryItemResult> {
  assertPositiveWholePacks(item.quantity);

  const now = new Date().toISOString();
  const displayName = normalizeDisplayText(item.name);
  const displayCategory = normalizeDisplayText(item.category);
  const packageUnit = normalizePackageUnit(item.unit);
  const batchCode = normalizeBatchCode(item.batch_code);
  const normalizedBatch = normalizeKeyPart(batchCode ?? "");
  const { netWeight, netWeightUnit } = normalizeNetWeightInput(
    item.net_weight,
    item.net_weight_unit,
  );

  const product = await resolveOrCreateProduct(
    db,
    {
      name: displayName,
      category: displayCategory,
      unit: packageUnit,
      net_weight: netWeight,
      net_weight_unit: netWeightUnit,
      photo_uri: item.photo_uri ?? null,
    },
    now,
  );

  // Merge into an existing active batch when product identity (including net weight per pack),
  // expiry date, and batch code match. Net weight per pack stays unchanged.
  const existing = await db.getFirstAsync<PantryItem>(
    `SELECT * FROM pantry_items
     WHERE status = 'active'
       AND quantity > 0
       AND product_id = ?
       AND expiry_date = ?
       AND COALESCE(lower(trim(batch_code)), '') = ?
     ORDER BY id ASC
     LIMIT 1`,
    [product.id, item.expiry_date, normalizedBatch],
  );

  let pantryItemId: number;
  let merged = false;
  let totalQuantity = item.quantity;
  let photoAttached = false;
  let transactionBatch: PantryItem;

  if (existing) {
    totalQuantity = Math.round(existing.quantity) + item.quantity;
    const shouldAttachPhoto = !existing.photo_uri && Boolean(item.photo_uri);
    const nextPhotoUri = shouldAttachPhoto
      ? item.photo_uri ?? null
      : existing.photo_uri;
    const earliestPurchaseDate =
      item.purchase_date < existing.purchase_date
        ? item.purchase_date
        : existing.purchase_date;

    await db.runAsync(
      `UPDATE pantry_items
       SET quantity = ?,
           purchase_date = ?,
           photo_uri = ?,
           updated_at = ?
       WHERE id = ? AND status = 'active'`,
      [totalQuantity, earliestPurchaseDate, nextPhotoUri, now, existing.id],
    );

    pantryItemId = existing.id;
    merged = true;
    photoAttached = shouldAttachPhoto;
    transactionBatch = {
      ...existing,
      quantity: item.quantity,
      photo_uri: nextPhotoUri,
    };
  } else {
    const result = await db.runAsync(
      `INSERT INTO pantry_items (
        product_id,
        name,
        normalized_name,
        quantity,
        unit,
        category,
        purchase_date,
        expiry_date,
        batch_code,
        net_weight,
        net_weight_unit,
        package_quantity,
        photo_uri,
        status,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'active', ?, ?)`,
      [
        product.id,
        product.name,
        product.normalized_name,
        item.quantity,
        product.default_unit,
        product.category,
        item.purchase_date,
        item.expiry_date,
        batchCode,
        product.net_weight,
        product.net_weight_unit,
        item.photo_uri ?? null,
        now,
        now,
      ],
    );

    pantryItemId = result.lastInsertRowId;
    photoAttached = Boolean(item.photo_uri);
    transactionBatch = {
      id: pantryItemId,
      product_id: product.id,
      name: product.name,
      normalized_name: product.normalized_name,
      quantity: item.quantity,
      unit: product.default_unit,
      category: product.category,
      purchase_date: item.purchase_date,
      expiry_date: item.expiry_date,
      batch_code: batchCode,
      net_weight: product.net_weight,
      net_weight_unit: product.net_weight_unit,
      package_quantity: null,
      photo_uri: item.photo_uri ?? null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
  }

  await writeTransaction(
    db,
    transactionBatch,
    "addition",
    item.quantity,
    now,
    item.note ?? null,
  );

  return {
    id: pantryItemId,
    productId: product.id,
    merged,
    totalQuantity,
    photoAttached,
  };
}

export async function addPantryItemWithinTransaction(
  db: SQLiteDatabase,
  item: CreatePantryItem,
): Promise<AddPantryItemResult> {
  return addPantryItemInTransaction(db, item);
}

export async function addPantryItem(
  db: SQLiteDatabase,
  item: CreatePantryItem,
): Promise<AddPantryItemResult> {
  let result: AddPantryItemResult = {
    id: 0,
    productId: 0,
    merged: false,
    totalQuantity: 0,
    photoAttached: false,
  };

  await db.withTransactionAsync(async () => {
    result = await addPantryItemInTransaction(db, item);
  });

  notifyPantryChanged();
  return result;
}

export async function getPantryItems(
  db: SQLiteDatabase,
): Promise<PantryItem[]> {
  return db.getAllAsync<PantryItem>(
    `SELECT * FROM pantry_items
     WHERE status = 'active' AND quantity > 0
     ORDER BY expiry_date ASC, id ASC`,
  );
}

/**
 * Returns consolidated package-based inventory groups from the SQLite
 * aggregated_pantry_inventory view, with active batches ordered FEFO.
 */
export async function getAggregatedPantryInventory(
  db: SQLiteDatabase,
): Promise<AggregatedPantryGroup[]> {
  const [rows, batches] = await Promise.all([
    db.getAllAsync<AggregatedPantryRow>(
      `SELECT * FROM aggregated_pantry_inventory
       ORDER BY earliest_expiry_date ASC, name ASC`,
    ),
    getPantryItems(db),
  ]);

  const batchesByProduct = new Map<number, PantryItem[]>();

  for (const batch of batches) {
    if (batch.product_id === null) {
      continue;
    }

    const list = batchesByProduct.get(batch.product_id);
    if (list) {
      list.push(batch);
    } else {
      batchesByProduct.set(batch.product_id, [batch]);
    }
  }

  return rows.map((row) => ({
    ...row,
    total_quantity: Math.round(row.total_quantity),
    batches: batchesByProduct.get(row.product_id) ?? [],
  }));
}

export async function getPantryItemById(
  db: SQLiteDatabase,
  id: number,
): Promise<PantryItem | null> {
  return db.getFirstAsync<PantryItem>(
    "SELECT * FROM pantry_items WHERE id = ?",
    [id],
  );
}

export async function updatePantryItem(
  db: SQLiteDatabase,
  id: number,
  updates: UpdatePantryItem,
): Promise<void> {
  let changed = false;

  await db.withTransactionAsync(async () => {
    const current = await db.getFirstAsync<PantryItem>(
      "SELECT * FROM pantry_items WHERE id = ?",
      [id],
    );

    if (!current) {
      throw new Error("Grocery item was not found.");
    }

    if (updates.quantity !== undefined) {
      assertPositiveWholePacks(updates.quantity);
    }

    const now = new Date().toISOString();

    const nextName =
      updates.name !== undefined
        ? normalizeDisplayText(updates.name)
        : current.name;
    const nextCategory =
      updates.category !== undefined
        ? normalizeDisplayText(updates.category)
        : current.category;
    const nextUnit =
      updates.unit !== undefined
        ? normalizePackageUnit(updates.unit)
        : current.unit;
    const nextQuantity =
      updates.quantity !== undefined
        ? updates.quantity
        : Math.round(current.quantity);
    const nextPurchaseDate = updates.purchase_date ?? current.purchase_date;
    const nextExpiryDate = updates.expiry_date ?? current.expiry_date;
    const nextBatchCode =
      updates.batch_code !== undefined
        ? normalizeBatchCode(updates.batch_code)
        : current.batch_code;
    const nextNetWeightInput =
      updates.net_weight !== undefined || updates.net_weight_unit !== undefined
        ? normalizeNetWeightInput(
            updates.net_weight !== undefined
              ? updates.net_weight
              : current.net_weight,
            updates.net_weight_unit !== undefined
              ? updates.net_weight_unit
              : current.net_weight_unit,
          )
        : normalizeNetWeightInput(current.net_weight, current.net_weight_unit);
    const nextPhotoUri =
      updates.photo_uri !== undefined ? updates.photo_uri : current.photo_uri;
    const nextStatus = updates.status ?? current.status;

    const product = await resolveOrCreateProduct(
      db,
      {
        name: nextName,
        category: nextCategory,
        unit: nextUnit,
        net_weight: nextNetWeightInput.netWeight,
        net_weight_unit: nextNetWeightInput.netWeightUnit,
        photo_uri: nextPhotoUri,
      },
      now,
    );

    await db.runAsync(
      `UPDATE pantry_items
       SET product_id = ?,
           name = ?,
           normalized_name = ?,
           quantity = ?,
           unit = ?,
           category = ?,
           purchase_date = ?,
           expiry_date = ?,
           batch_code = ?,
           net_weight = ?,
           net_weight_unit = ?,
           photo_uri = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        product.id,
        product.name,
        product.normalized_name,
        nextQuantity,
        product.default_unit,
        product.category,
        nextPurchaseDate,
        nextExpiryDate,
        nextBatchCode,
        product.net_weight,
        product.net_weight_unit,
        nextPhotoUri,
        nextStatus,
        now,
        id,
      ],
    );

    const updatedItem: PantryItem = {
      ...current,
      product_id: product.id,
      name: product.name,
      normalized_name: product.normalized_name,
      quantity: nextQuantity,
      unit: product.default_unit,
      category: product.category,
      purchase_date: nextPurchaseDate,
      expiry_date: nextExpiryDate,
      batch_code: nextBatchCode,
      net_weight: product.net_weight,
      net_weight_unit: product.net_weight_unit,
      photo_uri: nextPhotoUri,
      status: nextStatus,
      updated_at: now,
    };

    const delta = nextQuantity - Math.round(current.quantity);
    if (delta !== 0) {
      await writeTransaction(
        db,
        updatedItem,
        delta > 0 ? "increment" : "decrement",
        Math.abs(delta),
        now,
        "Edited package count",
      );
    }

    changed = true;
  });

  if (changed) {
    notifyPantryChanged();
  }
}

async function changePantryQuantity(
  db: SQLiteDatabase,
  id: number,
  quantity: number,
  action: QuantityAction,
  note: string | null = null,
): Promise<number> {
  assertPositiveWholePacks(quantity);
  let remaining = 0;

  await db.withTransactionAsync(async () => {
    const item = await db.getFirstAsync<PantryItem>(
      `SELECT * FROM pantry_items
       WHERE id = ? AND status = 'active'`,
      [id],
    );

    if (!item) {
      throw new Error("Active grocery item was not found.");
    }

    const currentPacks = Math.round(item.quantity);
    if (action !== "increment" && quantity > currentPacks) {
      throw new Error(
        `Cannot remove ${quantity}; only ${currentPacks} available.`,
      );
    }

    remaining =
      action === "increment" ? currentPacks + quantity : currentPacks - quantity;
    const now = new Date().toISOString();

    await writeTransaction(db, item, action, quantity, now, note);

    if (remaining > 0) {
      await db.runAsync(
        `UPDATE pantry_items
         SET quantity = ?, status = 'active', updated_at = ?
         WHERE id = ?`,
        [remaining, now, id],
      );
    } else if (action === "consumption" || action === "waste") {
      const nextStatus: PantryItemStatus =
        action === "waste" ? "wasted" : "consumed";
      await db.runAsync(
        `UPDATE pantry_items
         SET quantity = 0, status = ?, updated_at = ?
         WHERE id = ?`,
        [nextStatus, now, id],
      );
    } else {
      await db.runAsync("DELETE FROM pantry_items WHERE id = ?", [id]);
    }
  });

  notifyPantryChanged();
  return remaining;
}

export function incrementPantryItem(
  db: SQLiteDatabase,
  id: number,
  quantity = 1,
): Promise<number> {
  return changePantryQuantity(db, id, quantity, "increment");
}

export function decrementPantryItem(
  db: SQLiteDatabase,
  id: number,
  quantity = 1,
): Promise<number> {
  return changePantryQuantity(db, id, quantity, "decrement");
}

export function consumePantryItem(
  db: SQLiteDatabase,
  id: number,
  quantity = 1,
  note?: string | null,
): Promise<number> {
  return changePantryQuantity(db, id, quantity, "consumption", note ?? null);
}

export function wastePantryItem(
  db: SQLiteDatabase,
  id: number,
  quantity = 1,
  note?: string | null,
): Promise<number> {
  return changePantryQuantity(db, id, quantity, "waste", note ?? null);
}

export function removePantryItemQuantity(
  db: SQLiteDatabase,
  id: number,
  quantity: number,
  note?: string | null,
): Promise<number> {
  return changePantryQuantity(db, id, quantity, "removal", note ?? null);
}

export async function deletePantryItem(
  db: SQLiteDatabase,
  id: number,
  note?: string | null,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const item = await db.getFirstAsync<PantryItem>(
      "SELECT * FROM pantry_items WHERE id = ?",
      [id],
    );

    if (!item) {
      return;
    }

    const remainingPacks = Math.round(item.quantity);
    if (item.status === "active" && remainingPacks > 0) {
      await writeTransaction(
        db,
        item,
        "removal",
        remainingPacks,
        new Date().toISOString(),
        note ?? "Removed entire batch",
      );
    }

    await db.runAsync("DELETE FROM pantry_items WHERE id = ?", [id]);
  });

  notifyPantryChanged();
}

async function getUnitQuantities(
  db: SQLiteDatabase,
  sql: string,
  params: (string | number)[] = [],
): Promise<UnitQuantity[]> {
  const rows = await db.getAllAsync<UnitQuantity>(sql, params);
  return rows.map((row) => ({
    unit: row.unit,
    quantity: Math.round(row.quantity),
  }));
}

async function getTotalPackCount(
  db: SQLiteDatabase,
  sql: string,
  params: (string | number)[] = [],
): Promise<number> {
  const row = await db.getFirstAsync<{ total: number | null }>(sql, params);
  return Math.round(row?.total ?? 0);
}

export async function getPantryInventoryStatistics(
  db: SQLiteDatabase,
  today: string,
  expiringThrough: string,
): Promise<PantryInventoryStatistics> {
  const [
    counts,
    packsAdded,
    packsConsumed,
    packsWasted,
    packsRemoved,
    packsExpiringSoon,
    packsExpired,
    available,
    consumed,
    wasted,
    removed,
    byCategory,
    expiringSoon,
    expired,
  ] = await Promise.all([
    db.getFirstAsync<{
      activeBatches: number | null;
      availableProducts: number | null;
      packsRemaining: number | null;
    }>(
      `SELECT
        COALESCE(SUM(batch_count), 0) AS activeBatches,
        COUNT(*) AS availableProducts,
        COALESCE(SUM(total_quantity), 0) AS packsRemaining
       FROM aggregated_pantry_inventory`,
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM inventory_transactions
       WHERE transaction_type IN ('opening_stock', 'addition', 'increment')`,
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM inventory_transactions
       WHERE transaction_type = 'consumption'`,
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM inventory_transactions
       WHERE transaction_type = 'waste'`,
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM inventory_transactions
       WHERE transaction_type = 'removal'`,
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM pantry_items
       WHERE status = 'active' AND quantity > 0
         AND expiry_date >= ? AND expiry_date <= ?`,
      [today, expiringThrough],
    ),
    getTotalPackCount(
      db,
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM pantry_items
       WHERE status = 'active' AND quantity > 0
         AND expiry_date < ?`,
      [today],
    ),
    getUnitQuantities(
      db,
      `SELECT unit, SUM(total_quantity) AS quantity
       FROM aggregated_pantry_inventory
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
    ),
    getUnitQuantities(
      db,
      `SELECT MIN(unit) AS unit, SUM(quantity) AS quantity
       FROM inventory_transactions
       WHERE transaction_type = 'consumption'
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
    ),
    getUnitQuantities(
      db,
      `SELECT MIN(unit) AS unit, SUM(quantity) AS quantity
       FROM inventory_transactions
       WHERE transaction_type = 'waste'
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
    ),
    getUnitQuantities(
      db,
      `SELECT MIN(unit) AS unit, SUM(quantity) AS quantity
       FROM inventory_transactions
       WHERE transaction_type = 'removal'
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
    ),
    db.getAllAsync<CategoryUnitQuantity>(
      `SELECT category, unit, SUM(total_quantity) AS quantity
       FROM aggregated_pantry_inventory
       GROUP BY lower(trim(category)), lower(trim(unit))
       ORDER BY lower(trim(category)), lower(trim(unit))`,
    ),
    getUnitQuantities(
      db,
      `SELECT MIN(unit) AS unit, SUM(quantity) AS quantity
       FROM pantry_items
       WHERE status = 'active' AND quantity > 0
         AND expiry_date >= ? AND expiry_date <= ?
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
      [today, expiringThrough],
    ),
    getUnitQuantities(
      db,
      `SELECT MIN(unit) AS unit, SUM(quantity) AS quantity
       FROM pantry_items
       WHERE status = 'active' AND quantity > 0
         AND expiry_date < ?
       GROUP BY lower(trim(unit))
       ORDER BY lower(trim(unit))`,
      [today],
    ),
  ]);

  const roundedByCategory = byCategory.map((row) => ({
    ...row,
    quantity: Math.round(row.quantity),
  }));

  const summaryMap = new Map<string, CategoryPackSummary>();
  for (const row of roundedByCategory) {
    const key = row.category.trim().toLowerCase();
    const existing = summaryMap.get(key);
    if (existing) {
      existing.totalPacks += row.quantity;
      existing.byUnit.push({ unit: row.unit, quantity: row.quantity });
    } else {
      summaryMap.set(key, {
        category: row.category,
        totalPacks: row.quantity,
        byUnit: [{ unit: row.unit, quantity: row.quantity }],
      });
    }
  }

  return {
    activeBatches: counts?.activeBatches ?? 0,
    availableProducts: counts?.availableProducts ?? 0,
    packsRemaining: Math.round(counts?.packsRemaining ?? 0),
    packsAdded,
    packsConsumed,
    packsWasted,
    packsRemoved,
    packsExpiringSoon,
    packsExpired,
    available,
    consumed,
    wasted,
    removed,
    byCategory: roundedByCategory,
    categorySummaries: Array.from(summaryMap.values()),
    expiringSoon,
    expired,
  };
}

export async function getInventoryTransactionsByType(
  db: SQLiteDatabase,
  type: InventoryTransactionType,
  limit = 10,
): Promise<InventoryTransaction[]> {
  return db.getAllAsync<InventoryTransaction>(
    `SELECT * FROM inventory_transactions
     WHERE transaction_type = ?
     ORDER BY occurred_at DESC, id DESC
     LIMIT ?`,
    [type, limit],
  );
}

export async function getRecentInventoryTransactions(
  db: SQLiteDatabase,
  limit = 15,
): Promise<InventoryTransaction[]> {
  return db.getAllAsync<InventoryTransaction>(
    `SELECT * FROM inventory_transactions
     ORDER BY occurred_at DESC, id DESC
     LIMIT ?`,
    [limit],
  );
}

export async function getPantryItemsByStatus(
  db: SQLiteDatabase,
  status: PantryItemStatus,
): Promise<PantryItem[]> {
  return db.getAllAsync<PantryItem>(
    `SELECT * FROM pantry_items
     WHERE status = ?
     ORDER BY updated_at DESC
     LIMIT 5`,
    [status],
  );
}

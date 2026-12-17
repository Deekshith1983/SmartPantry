import type { SQLiteDatabase } from "expo-sqlite";

import type {
  PantryItem,
  CreatePantryItem,
  UpdatePantryItem,
} from "../models/pantryItem";

import type { PantryItemStatus } from "../models/pantryItem";
import { notifyPantryChanged } from "../utils/pantryEvents";

export async function addPantryItem(
  db: SQLiteDatabase,
  item: CreatePantryItem,
): Promise<number> {
  const now = new Date().toISOString();

  const result = await db.runAsync(
    `INSERT INTO pantry_items (
      name,
      quantity,
      unit,
      category,
      purchase_date,
      expiry_date,
      photo_uri,
      status,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.name,
      item.quantity,
      item.unit,
      item.category,
      item.purchase_date,
      item.expiry_date,
      item.photo_uri ?? null,
      "active",
      now,
      now,
    ],
  );

  notifyPantryChanged();

  return result.lastInsertRowId;
}

export async function getPantryItems(
  db: SQLiteDatabase,
): Promise<PantryItem[]> {
  return db.getAllAsync<PantryItem>(
    `SELECT * FROM pantry_items
     WHERE status = ?
     ORDER BY expiry_date ASC`,
    ["active"],
  );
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
  const allowedFields = [
    "name",
    "quantity",
    "unit",
    "category",
    "purchase_date",
    "expiry_date",
    "photo_uri",
    "status",
  ] as const;

  const entries = Object.entries(updates).filter(
    ([key, value]) =>
      allowedFields.includes(key as (typeof allowedFields)[number]) &&
      value !== undefined,
  );

  if (entries.length === 0) {
    return;
  }

  const setClause = entries.map(([key]) => `${key} = ?`).join(", ");

  const values = entries.map(([, value]) => value);

  await db.runAsync(
    `UPDATE pantry_items
     SET ${setClause}, updated_at = ?
     WHERE id = ?`,
    [...values, new Date().toISOString(), id],
  );

  notifyPantryChanged();
}

export async function deletePantryItem(
  db: SQLiteDatabase,
  id: number,
): Promise<void> {
  await db.runAsync("DELETE FROM pantry_items WHERE id = ?", [id]);
  notifyPantryChanged();
}

export async function getPantryStatistics(db: SQLiteDatabase) {
  const result = await db.getFirstAsync<{
    total: number;
    active: number;
    consumed: number;
    wasted: number;
  }>(
    `SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN status = 'consumed' THEN 1 ELSE 0 END) AS consumed,
      SUM(CASE WHEN status = 'wasted' THEN 1 ELSE 0 END) AS wasted
    FROM pantry_items`,
  );

  return {
    total: result?.total ?? 0,
    active: result?.active ?? 0,
    consumed: result?.consumed ?? 0,
    wasted: result?.wasted ?? 0,
  };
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

import type { SQLiteDatabase } from "expo-sqlite";

import type {
  ShoppingList,
  ShoppingListItem,
  CreateShoppingList,
  CreateShoppingListItem,
} from "../models/shoppingList";
import { notifyPantryChanged } from "../utils/pantryEvents";

// Get all shopping lists
export async function getShoppingLists(
  db: SQLiteDatabase,
): Promise<ShoppingList[]> {
  return db.getAllAsync<ShoppingList>(
    `SELECT * FROM shopping_lists ORDER BY created_at DESC`,
  );
}

// Get a shopping list by ID
export async function getShoppingListById(
  db: SQLiteDatabase,
  id: number,
): Promise<ShoppingList | null> {
  return db.getFirstAsync<ShoppingList>(
    `SELECT * FROM shopping_lists WHERE id = ?`,
    [id],
  );
}

// Create a shopping list
export async function addShoppingList(
  db: SQLiteDatabase,
  data: CreateShoppingList,
): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO shopping_lists (name, created_at)
     VALUES (?, CURRENT_TIMESTAMP)`,
    [data.name.trim()],
  );

  return result.lastInsertRowId;
}

// Update a shopping list name
export async function updateShoppingList(
  db: SQLiteDatabase,
  id: number,
  name: string,
): Promise<void> {
  await db.runAsync(`UPDATE shopping_lists SET name = ? WHERE id = ?`, [
    name.trim(),
    id,
  ]);
}

// Delete a shopping list
export async function deleteShoppingList(
  db: SQLiteDatabase,
  id: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM shopping_list_items WHERE list_id = ?`, [
      id,
    ]);

    await db.runAsync(`DELETE FROM shopping_lists WHERE id = ?`, [id]);
  });
}

// Get all items belonging to a shopping list
export async function getShoppingListItems(
  db: SQLiteDatabase,
  listId: number,
): Promise<ShoppingListItem[]> {
  return db.getAllAsync<ShoppingListItem>(
    `SELECT * FROM shopping_list_items WHERE list_id = ? ORDER BY id DESC`,
    [listId],
  );
}

// Add an item to a shopping list
export async function addShoppingListItem(
  db: SQLiteDatabase,
  data: CreateShoppingListItem,
): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO shopping_list_items
      (list_id, name, quantity, unit, category)
     VALUES (?, ?, ?, ?, ?)`,
    [data.list_id, data.name.trim(), data.quantity, data.unit, data.category],
  );

  return result.lastInsertRowId;
}

// Update a shopping list item
export async function updateShoppingListItem(
  db: SQLiteDatabase,
  id: number,
  data: CreateShoppingListItem,
): Promise<void> {
  await db.runAsync(
    `UPDATE shopping_list_items
     SET name = ?, quantity = ?, unit = ?, category = ?
     WHERE id = ? AND list_id = ?`,
    [
      data.name.trim(),
      data.quantity,
      data.unit,
      data.category,
      id,
      data.list_id,
    ],
  );
}

// Delete a shopping list item
export async function deleteShoppingListItem(
  db: SQLiteDatabase,
  id: number,
): Promise<void> {
  await db.runAsync(`DELETE FROM shopping_list_items WHERE id = ?`, [id]);
}

// Mark an item as purchased or not purchased
export async function updateShoppingItemPurchased(
  db: SQLiteDatabase,
  id: number,
  isPurchased: boolean,
): Promise<void> {
  await db.runAsync(
    `UPDATE shopping_list_items
     SET is_purchased = ?
     WHERE id = ?`,
    [isPurchased ? 1 : 0, id],
  );
}

//move item from listToPurchase

export async function movePurchasedShoppingItemToPantry(
  db: SQLiteDatabase,
  shoppingItemId: number,
  expiryDate: string,
): Promise<number> {
  let pantryItemId = 0;

  await db.withTransactionAsync(async () => {
    const shoppingItem = await db.getFirstAsync<ShoppingListItem>(
      `SELECT * FROM shopping_list_items WHERE id = ?`,
      [shoppingItemId],
    );

    if (!shoppingItem) {
      throw new Error("Shopping item not found.");
    }

    if (shoppingItem.pantry_item_id !== null) {
      throw new Error("This item has already been moved to the pantry.");
    }

    const now = new Date().toISOString();
    const today = new Date();
    const purchaseDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");

    const result = await db.runAsync(
      `INSERT INTO pantry_items (
        name, quantity, unit, category, purchase_date,
        expiry_date, photo_uri, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shoppingItem.name,
        shoppingItem.quantity,
        shoppingItem.unit,
        shoppingItem.category,
        purchaseDate,
        expiryDate,
        null,
        "active",
        now,
        now,
      ],
    );

    pantryItemId = result.lastInsertRowId;

    const updateResult = await db.runAsync(
      `UPDATE shopping_list_items
       SET pantry_item_id = ?, is_purchased = 1
       WHERE id = ? AND pantry_item_id IS NULL`,
      [pantryItemId, shoppingItemId],
    );

    if (updateResult.changes !== 1) {
      throw new Error("Unable to link shopping item to pantry.");
    }
  });

  notifyPantryChanged();

  return pantryItemId;
}

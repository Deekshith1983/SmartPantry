import type { SQLiteDatabase } from "expo-sqlite";

const DATABASE_VERSION = 1;

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync("PRAGMA foreign_keys = ON;");

  await db.execAsync("PRAGMA journal_mode = WAL;");

  const result = await db.getFirstAsync<{
    user_version: number;
  }>("PRAGMA user_version;");

  const currentVersion = result?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) {
    return;
  }

  if (currentVersion === 0) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS pantry_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        category TEXT NOT NULL,
        purchase_date TEXT NOT NULL,
        expiry_date TEXT NOT NULL,
        photo_uri TEXT,
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'consumed', 'wasted')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS shopping_lists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS shopping_list_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        list_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL,
        category TEXT NOT NULL,
        is_purchased INTEGER NOT NULL DEFAULT 0,
        pantry_item_id INTEGER,
        FOREIGN KEY (list_id)
          REFERENCES shopping_lists(id)
          ON DELETE CASCADE,
        FOREIGN KEY (pantry_item_id)
          REFERENCES pantry_items(id)
          ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL UNIQUE,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_pantry_expiry
      ON pantry_items(expiry_date);

      CREATE INDEX IF NOT EXISTS idx_pantry_status
      ON pantry_items(status);

      CREATE INDEX IF NOT EXISTS idx_shopping_list_id
      ON shopping_list_items(list_id);
    `);
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
}

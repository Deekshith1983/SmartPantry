import type { SQLiteDatabase } from "expo-sqlite";

import {
  buildNetWeightKey,
  isWeightOrVolumeUnit,
  normalizeDisplayText,
  normalizeKeyPart,
  normalizeNetWeightUnit,
  normalizePackageUnit,
  normalizeUnit,
  roundQuantity,
} from "../utils/inventoryUtils";

const DATABASE_VERSION = 4;

async function addColumnIfMissing(
  db: SQLiteDatabase,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table});`,
  );

  if (columns.some((col) => col.name === column)) {
    return;
  }

  await db.execAsync(
    `ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`,
  );
}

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

  if (currentVersion < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS inventory_transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pantry_item_id INTEGER,
          item_name TEXT NOT NULL,
          category TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity > 0),
          unit TEXT NOT NULL,
          purchase_date TEXT NOT NULL,
          expiry_date TEXT NOT NULL,
          transaction_type TEXT NOT NULL CHECK (
            transaction_type IN (
              'opening_stock',
              'addition',
              'increment',
              'decrement',
              'consumption',
              'waste',
              'adjustment',
              'removal'
            )
          ),
          occurred_at TEXT NOT NULL,
          FOREIGN KEY (pantry_item_id)
            REFERENCES pantry_items(id)
            ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_inventory_transactions_type_time
        ON inventory_transactions(transaction_type, occurred_at DESC);

        CREATE INDEX IF NOT EXISTS idx_inventory_transactions_unit
        ON inventory_transactions(unit);
      `);

      await db.runAsync(`
        INSERT INTO inventory_transactions (
          pantry_item_id,
          item_name,
          category,
          quantity,
          unit,
          purchase_date,
          expiry_date,
          transaction_type,
          occurred_at
        )
        SELECT
          id,
          name,
          category,
          quantity,
          unit,
          purchase_date,
          expiry_date,
          CASE status
            WHEN 'active' THEN 'opening_stock'
            WHEN 'consumed' THEN 'consumption'
            WHEN 'wasted' THEN 'waste'
          END,
          COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
        FROM pantry_items
        WHERE quantity > 0;
      `);

      await db.execAsync("PRAGMA user_version = 2;");
    });
  }

  if (currentVersion < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          normalized_name TEXT NOT NULL,
          category TEXT NOT NULL,
          normalized_category TEXT NOT NULL,
          default_unit TEXT NOT NULL,
          normalized_unit TEXT NOT NULL,
          photo_uri TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (normalized_name, normalized_category, normalized_unit)
        );

        CREATE INDEX IF NOT EXISTS idx_products_normalized_name
        ON products(normalized_name);
      `);

      await addColumnIfMissing(
        db,
        "pantry_items",
        "product_id",
        "INTEGER REFERENCES products(id) ON DELETE SET NULL",
      );
      await addColumnIfMissing(db, "pantry_items", "normalized_name", "TEXT");
      await addColumnIfMissing(db, "pantry_items", "batch_code", "TEXT");
      await addColumnIfMissing(db, "pantry_items", "package_quantity", "REAL");

      await addColumnIfMissing(
        db,
        "inventory_transactions",
        "product_id",
        "INTEGER REFERENCES products(id) ON DELETE SET NULL",
      );
      await addColumnIfMissing(
        db,
        "inventory_transactions",
        "batch_code",
        "TEXT",
      );
      await addColumnIfMissing(db, "inventory_transactions", "note", "TEXT");

      const existingItems = await db.getAllAsync<{
        id: number;
        name: string;
        category: string;
        unit: string;
        photo_uri: string | null;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT id, name, category, unit, photo_uri, created_at, updated_at
         FROM pantry_items
         ORDER BY id ASC`,
      );

      for (const item of existingItems) {
        const displayName = normalizeDisplayText(item.name);
        const normalizedName = normalizeKeyPart(displayName);
        const displayCategory = normalizeDisplayText(item.category);
        const normalizedCategory = normalizeKeyPart(displayCategory);
        const canonicalUnit = normalizeUnit(item.unit);
        const normalizedUnit = normalizeKeyPart(canonicalUnit);
        const timestamp =
          item.updated_at || item.created_at || new Date().toISOString();

        await db.runAsync(
          `INSERT OR IGNORE INTO products (
            name,
            normalized_name,
            category,
            normalized_category,
            default_unit,
            normalized_unit,
            photo_uri,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            displayName,
            normalizedName,
            displayCategory,
            normalizedCategory,
            canonicalUnit,
            normalizedUnit,
            item.photo_uri,
            item.created_at || timestamp,
            timestamp,
          ],
        );

        const product = await db.getFirstAsync<{
          id: number;
          photo_uri: string | null;
        }>(
          `SELECT id, photo_uri FROM products
           WHERE normalized_name = ?
             AND normalized_category = ?
             AND normalized_unit = ?`,
          [normalizedName, normalizedCategory, normalizedUnit],
        );

        if (!product) {
          continue;
        }

        if (!product.photo_uri && item.photo_uri) {
          await db.runAsync(
            `UPDATE products SET photo_uri = ?, updated_at = ? WHERE id = ?`,
            [item.photo_uri, timestamp, product.id],
          );
        }

        await db.runAsync(
          `UPDATE pantry_items
           SET product_id = ?,
               name = ?,
               normalized_name = ?,
               category = ?,
               unit = ?
           WHERE id = ?`,
          [
            product.id,
            displayName,
            normalizedName,
            displayCategory,
            canonicalUnit,
            item.id,
          ],
        );

        await db.runAsync(
          `UPDATE inventory_transactions
           SET product_id = ?, unit = ?
           WHERE pantry_item_id = ? AND product_id IS NULL`,
          [product.id, canonicalUnit, item.id],
        );
      }

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_pantry_product_status_expiry
        ON pantry_items(product_id, status, expiry_date);

        CREATE INDEX IF NOT EXISTS idx_inventory_transactions_product
        ON inventory_transactions(product_id, transaction_type, occurred_at DESC);

        PRAGMA user_version = 3;
      `);
    });
  }

  if (currentVersion < 4) {
    // Disable foreign keys only while rebuilding products table to widen its UNIQUE constraint
    // with net_weight_key (so a 35 g pack and a 400 g pack remain distinct products).
    await db.execAsync("PRAGMA foreign_keys = OFF;");

    try {
      await db.withTransactionAsync(async () => {
        await addColumnIfMissing(db, "pantry_items", "net_weight", "REAL");
        await addColumnIfMissing(db, "pantry_items", "net_weight_unit", "TEXT");
        await addColumnIfMissing(
          db,
          "inventory_transactions",
          "net_weight",
          "REAL",
        );
        await addColumnIfMissing(
          db,
          "inventory_transactions",
          "net_weight_unit",
          "TEXT",
        );

        await db.execAsync(`
          DROP VIEW IF EXISTS aggregated_pantry_inventory;

          CREATE TABLE products_v4 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            normalized_name TEXT NOT NULL,
            category TEXT NOT NULL,
            normalized_category TEXT NOT NULL,
            default_unit TEXT NOT NULL,
            normalized_unit TEXT NOT NULL,
            net_weight REAL,
            net_weight_unit TEXT,
            net_weight_key TEXT NOT NULL DEFAULT '',
            photo_uri TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (normalized_name, normalized_category, normalized_unit, net_weight_key)
          );
        `);

        // Rebuild product rows using package-based units and separate net weight metadata.
        const oldProducts = await db.getAllAsync<{
          id: number;
          name: string;
          normalized_name: string;
          category: string;
          normalized_category: string;
          default_unit: string;
          normalized_unit: string;
          photo_uri: string | null;
          created_at: string;
          updated_at: string;
        }>(`SELECT * FROM products ORDER BY id ASC`);

        const items = await db.getAllAsync<{
          id: number;
          product_id: number | null;
          name: string;
          category: string;
          quantity: number;
          unit: string;
          package_quantity: number | null;
          net_weight: number | null;
          net_weight_unit: string | null;
          photo_uri: string | null;
          created_at: string;
          updated_at: string;
        }>(`SELECT * FROM pantry_items ORDER BY id ASC`);

        // Map old product IDs into v4 product keys.
        const idToProductInfo = new Map<
          number,
          {
            name: string;
            normalizedName: string;
            category: string;
            normalizedCategory: string;
            packageUnit: string;
            normalizedUnit: string;
            netWeight: number | null;
            netWeightUnit: string | null;
            netWeightKey: string;
            photoUri: string | null;
            createdAt: string;
            updatedAt: string;
          }
        >();

        for (const p of oldProducts) {
          const packageUnit = normalizePackageUnit(p.default_unit);
          idToProductInfo.set(p.id, {
            name: normalizeDisplayText(p.name),
            normalizedName: normalizeKeyPart(p.name),
            category: normalizeDisplayText(p.category),
            normalizedCategory: normalizeKeyPart(p.category),
            packageUnit,
            normalizedUnit: normalizeKeyPart(packageUnit),
            netWeight: null,
            netWeightUnit: null,
            netWeightKey: "",
            photoUri: p.photo_uri,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          });
        }

        // Convert legacy pantry rows that stored total weight/volume into package counts + net weight per pack.
        const migratedProductIds = new Map<string, number>();
        const productIdUpdates: { oldId: number; newId: number }[] = [];

        const insertV4Product = async (info: {
          preferredId?: number;
          name: string;
          normalizedName: string;
          category: string;
          normalizedCategory: string;
          packageUnit: string;
          normalizedUnit: string;
          netWeight: number | null;
          netWeightUnit: string | null;
          netWeightKey: string;
          photoUri: string | null;
          createdAt: string;
          updatedAt: string;
        }): Promise<number> => {
          const lookupKey = `${info.normalizedName}|${info.normalizedCategory}|${info.normalizedUnit}|${info.netWeightKey}`;
          const existingId = migratedProductIds.get(lookupKey);
          if (existingId !== undefined) {
            if (info.photoUri) {
              await db.runAsync(
                `UPDATE products_v4
                 SET photo_uri = COALESCE(photo_uri, ?)
                 WHERE id = ?`,
                [info.photoUri, existingId],
              );
            }
            return existingId;
          }

          let insertedId: number;
          if (info.preferredId !== undefined) {
            const occupied = await db.getFirstAsync<{ id: number }>(
              `SELECT id FROM products_v4 WHERE id = ?`,
              [info.preferredId],
            );
            if (!occupied) {
              await db.runAsync(
                `INSERT INTO products_v4 (
                  id, name, normalized_name, category, normalized_category,
                  default_unit, normalized_unit, net_weight, net_weight_unit,
                  net_weight_key, photo_uri, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  info.preferredId,
                  info.name,
                  info.normalizedName,
                  info.category,
                  info.normalizedCategory,
                  info.packageUnit,
                  info.normalizedUnit,
                  info.netWeight,
                  info.netWeightUnit,
                  info.netWeightKey,
                  info.photoUri,
                  info.createdAt,
                  info.updatedAt,
                ],
              );
              insertedId = info.preferredId;
            } else {
              const res = await db.runAsync(
                `INSERT INTO products_v4 (
                  name, normalized_name, category, normalized_category,
                  default_unit, normalized_unit, net_weight, net_weight_unit,
                  net_weight_key, photo_uri, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  info.name,
                  info.normalizedName,
                  info.category,
                  info.normalizedCategory,
                  info.packageUnit,
                  info.normalizedUnit,
                  info.netWeight,
                  info.netWeightUnit,
                  info.netWeightKey,
                  info.photoUri,
                  info.createdAt,
                  info.updatedAt,
                ],
              );
              insertedId = res.lastInsertRowId;
            }
          } else {
            const res = await db.runAsync(
              `INSERT INTO products_v4 (
                name, normalized_name, category, normalized_category,
                default_unit, normalized_unit, net_weight, net_weight_unit,
                net_weight_key, photo_uri, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                info.name,
                info.normalizedName,
                info.category,
                info.normalizedCategory,
                info.packageUnit,
                info.normalizedUnit,
                info.netWeight,
                info.netWeightUnit,
                info.netWeightKey,
                info.photoUri,
                info.createdAt,
                info.updatedAt,
              ],
            );
            insertedId = res.lastInsertRowId;
          }

          migratedProductIds.set(lookupKey, insertedId);
          return insertedId;
        };

        for (const item of items) {
          let netWeight: number | null = item.net_weight ?? null;
          let netWeightUnit: string | null = normalizeNetWeightUnit(
            item.net_weight_unit,
          );
          let packQuantity = item.quantity;
          let packageUnit = normalizePackageUnit(item.unit);

          if (
            item.package_quantity !== null &&
            item.package_quantity > 0 &&
            isWeightOrVolumeUnit(item.unit)
          ) {
            netWeight = roundQuantity(item.package_quantity);
            netWeightUnit = normalizeNetWeightUnit(item.unit);
            packQuantity = Math.max(
              1,
              Math.round(item.quantity / item.package_quantity),
            );
            packageUnit = "pack";
          } else if (isWeightOrVolumeUnit(item.unit)) {
            netWeight = roundQuantity(item.quantity);
            netWeightUnit = normalizeNetWeightUnit(item.unit);
            packQuantity = item.quantity > 0 ? 1 : 0;
            packageUnit = "pack";
          } else {
            packQuantity =
              item.quantity > 0 ? Math.max(1, Math.round(item.quantity)) : 0;
          }

          const displayName = normalizeDisplayText(item.name);
          const normalizedName = normalizeKeyPart(displayName);
          const displayCategory = normalizeDisplayText(item.category);
          const normalizedCategory = normalizeKeyPart(displayCategory);
          const normalizedUnit = normalizeKeyPart(packageUnit);
          const netWeightKey = buildNetWeightKey(netWeight, netWeightUnit);
          const timestamp =
            item.updated_at || item.created_at || new Date().toISOString();

          const newProductId = await insertV4Product({
            preferredId: item.product_id ?? undefined,
            name: displayName,
            normalizedName,
            category: displayCategory,
            normalizedCategory,
            packageUnit,
            normalizedUnit,
            netWeight,
            netWeightUnit,
            netWeightKey,
            photoUri:
              item.photo_uri ??
              (item.product_id !== null
                ? (idToProductInfo.get(item.product_id)?.photoUri ?? null)
                : null),
            createdAt: item.created_at || timestamp,
            updatedAt: timestamp,
          });

          if (item.product_id !== null && item.product_id !== newProductId) {
            productIdUpdates.push({
              oldId: item.product_id,
              newId: newProductId,
            });
          }

          await db.runAsync(
            `UPDATE pantry_items
             SET product_id = ?,
                 name = ?,
                 normalized_name = ?,
                 category = ?,
                 quantity = ?,
                 unit = ?,
                 net_weight = ?,
                 net_weight_unit = ?,
                 package_quantity = NULL
             WHERE id = ?`,
            [
              newProductId,
              displayName,
              normalizedName,
              displayCategory,
              packQuantity,
              packageUnit,
              netWeight,
              netWeightUnit,
              item.id,
            ],
          );

          if (
            item.package_quantity !== null &&
            item.package_quantity > 0 &&
            isWeightOrVolumeUnit(item.unit)
          ) {
            await db.runAsync(
              `UPDATE inventory_transactions
               SET product_id = ?,
                   quantity = MAX(1, CAST(ROUND(quantity / ?) AS INTEGER)),
                   unit = ?,
                   net_weight = ?,
                   net_weight_unit = ?
               WHERE pantry_item_id = ?`,
              [
                newProductId,
                item.package_quantity,
                packageUnit,
                netWeight,
                netWeightUnit,
                item.id,
              ],
            );
          } else if (isWeightOrVolumeUnit(item.unit)) {
            await db.runAsync(
              `UPDATE inventory_transactions
               SET product_id = ?,
                   quantity = 1,
                   unit = ?,
                   net_weight = ?,
                   net_weight_unit = ?
               WHERE pantry_item_id = ?`,
              [newProductId, packageUnit, netWeight, netWeightUnit, item.id],
            );
          } else {
            await db.runAsync(
              `UPDATE inventory_transactions
               SET product_id = ?,
                   quantity = MAX(1, CAST(ROUND(quantity) AS INTEGER)),
                   unit = ?,
                   net_weight = ?,
                   net_weight_unit = ?
               WHERE pantry_item_id = ?`,
              [newProductId, packageUnit, netWeight, netWeightUnit, item.id],
            );
          }
        }

        // Preserve any old products that had no active/inactive rows left (e.g. referenced by orphan transactions).
        for (const oldProduct of oldProducts) {
          const info = idToProductInfo.get(oldProduct.id);
          if (!info) {
            continue;
          }
          const newId = await insertV4Product({
            preferredId: oldProduct.id,
            ...info,
          });
          if (newId !== oldProduct.id) {
            productIdUpdates.push({ oldId: oldProduct.id, newId });
          }
        }

        // Re-link any orphaned transactions to their canonical v4 product_id and package unit.
        const orphanTransactions = await db.getAllAsync<{
          id: number;
          product_id: number | null;
          item_name: string;
          category: string;
          quantity: number;
          unit: string;
        }>(
          `SELECT id, product_id, item_name, category, quantity, unit
           FROM inventory_transactions
           WHERE pantry_item_id IS NULL`,
        );

        for (const tx of orphanTransactions) {
          let nextProductId = tx.product_id;
          if (nextProductId !== null) {
            const remap = productIdUpdates.find(
              (u) => u.oldId === nextProductId,
            );
            if (remap) {
              nextProductId = remap.newId;
            }
          }

          if (nextProductId === null) {
            const match = await db.getFirstAsync<{ id: number }>(
              `SELECT id FROM products_v4
               WHERE normalized_name = ?
                 AND normalized_category = ?
               ORDER BY id ASC
               LIMIT 1`,
              [normalizeKeyPart(tx.item_name), normalizeKeyPart(tx.category)],
            );
            if (match) {
              nextProductId = match.id;
            }
          }

          const nextUnit = normalizePackageUnit(tx.unit);
          const nextNetWeight = isWeightOrVolumeUnit(tx.unit)
            ? roundQuantity(tx.quantity)
            : null;
          const nextNetWeightUnit = isWeightOrVolumeUnit(tx.unit)
            ? normalizeNetWeightUnit(tx.unit)
            : null;
          const nextQuantity = isWeightOrVolumeUnit(tx.unit)
            ? 1
            : Math.max(1, Math.round(tx.quantity));

          await db.runAsync(
            `UPDATE inventory_transactions
             SET product_id = ?,
                 quantity = ?,
                 unit = ?,
                 net_weight = COALESCE(net_weight, ?),
                 net_weight_unit = COALESCE(net_weight_unit, ?)
             WHERE id = ?`,
            [
              nextProductId,
              nextQuantity,
              nextUnit,
              nextNetWeight,
              nextNetWeightUnit,
              tx.id,
            ],
          );
        }

        await db.execAsync(`
          DROP TABLE products;
          ALTER TABLE products_v4 RENAME TO products;

          CREATE INDEX IF NOT EXISTS idx_products_normalized_name
          ON products(normalized_name);

          CREATE VIEW aggregated_pantry_inventory AS
          SELECT
            p.id AS product_id,
            p.name AS name,
            p.category AS category,
            p.default_unit AS unit,
            p.net_weight AS net_weight,
            p.net_weight_unit AS net_weight_unit,
            CAST(ROUND(SUM(i.quantity)) AS INTEGER) AS total_quantity,
            COUNT(i.id) AS batch_count,
            MIN(i.expiry_date) AS earliest_expiry_date,
            MAX(i.created_at) AS latest_added_at,
            MIN(i.purchase_date) AS earliest_purchase_date,
            COALESCE(
              (SELECT i2.photo_uri
               FROM pantry_items i2
               WHERE i2.product_id = p.id
                 AND i2.status = 'active'
                 AND i2.quantity > 0
                 AND i2.photo_uri IS NOT NULL
               ORDER BY i2.expiry_date ASC, i2.id ASC
               LIMIT 1),
              p.photo_uri
            ) AS photo_uri
          FROM products p
          INNER JOIN pantry_items i ON i.product_id = p.id
          WHERE i.status = 'active' AND i.quantity > 0
          GROUP BY p.id;

          PRAGMA user_version = ${DATABASE_VERSION};
        `);
      });
    } finally {
      await db.execAsync("PRAGMA foreign_keys = ON;");
    }
  }
}

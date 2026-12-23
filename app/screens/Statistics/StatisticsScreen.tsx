import React, { useCallback, useEffect, useState } from "react";

import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";
import type {
  InventoryTransaction,
  InventoryTransactionType,
  PantryInventoryStatistics,
} from "../../models/pantryItem";
import {
  getInventoryTransactionsByType,
  getPantryInventoryStatistics,
  getRecentInventoryTransactions,
} from "../../repositories/pantryRepository";
import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";
import {
  formatNetWeight,
  formatPackCount,
  formatUnitQuantities,
} from "../../utils/inventoryUtils";
import { subscribeToPantryChanges } from "../../utils/pantryEvents";

const TRANSACTION_META: Record<
  InventoryTransactionType,
  { label: string; sign: string; color: string }
> = {
  opening_stock: { label: "Opening", sign: "+", color: "#2563EB" },
  addition: { label: "Added", sign: "+", color: "#16A34A" },
  increment: { label: "Increased", sign: "+", color: "#16A34A" },
  decrement: { label: "Decreased", sign: "−", color: "#D97706" },
  consumption: { label: "Consumed", sign: "−", color: "#2563EB" },
  waste: { label: "Wasted", sign: "−", color: "#DC2626" },
  adjustment: { label: "Adjusted", sign: "±", color: "#6B7280" },
  removal: { label: "Removed", sign: "−", color: "#DC2626" },
};

export default function StatisticsScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();

  const [statistics, setStatistics] = useState<PantryInventoryStatistics>({
    activeBatches: 0,
    availableProducts: 0,
    packsAdded: 0,
    packsConsumed: 0,
    packsWasted: 0,
    packsRemaining: 0,
    packsRemoved: 0,
    packsExpiringSoon: 0,
    packsExpired: 0,
    available: [],
    consumed: [],
    wasted: [],
    removed: [],
    byCategory: [],
    categorySummaries: [],
    expiringSoon: [],
    expired: [],
  });

  const [consumedItems, setConsumedItems] = useState<InventoryTransaction[]>(
    [],
  );
  const [wastedItems, setWastedItems] = useState<InventoryTransaction[]>([]);
  const [recentActivity, setRecentActivity] = useState<InventoryTransaction[]>(
    [],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStatistics = useCallback(
    async (isActive: () => boolean = () => true) => {
      try {
        setIsLoading(true);
        setError("");

        const today = new Date();
        const expiringThrough = new Date(today);
        expiringThrough.setDate(expiringThrough.getDate() + 3);

        const [stats, consumed, wasted, recent] = await Promise.all([
          getPantryInventoryStatistics(
            db,
            formatDateForDatabase(today),
            formatDateForDatabase(expiringThrough),
          ),
          getInventoryTransactionsByType(db, "consumption"),
          getInventoryTransactionsByType(db, "waste"),
          getRecentInventoryTransactions(db, 12),
        ]);

        if (isActive()) {
          setStatistics(stats);
          setConsumedItems(consumed);
          setWastedItems(wasted);
          setRecentActivity(recent);
        }
      } catch (err) {
        if (isActive()) {
          setError(
            err instanceof Error ? err.message : "Unable to load statistics.",
          );
        }
      } finally {
        if (isActive()) {
          setIsLoading(false);
        }
      }
    },
    [db],
  );

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      void loadStatistics(() => isActive);

      return () => {
        isActive = false;
      };
    }, [loadStatistics]),
  );

  useEffect(() => {
    let isActive = true;
    const unsubscribe = subscribeToPantryChanges(() => {
      void loadStatistics(() => isActive);
    });

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [loadStatistics]);

  const statisticCards = [
    {
      title: "Packs added",
      value: String(statistics.packsAdded),
      subtitle: undefined,
      color: "#16A34A",
    },
    {
      title: "Packs consumed",
      value: String(statistics.packsConsumed),
      subtitle:
        statistics.consumed.length > 0
          ? formatUnitQuantities(statistics.consumed)
          : undefined,
      color: "#2563EB",
    },
    {
      title: "Packs wasted",
      value: String(statistics.packsWasted),
      subtitle:
        statistics.wasted.length > 0
          ? formatUnitQuantities(statistics.wasted)
          : undefined,
      color: "#DC2626",
    },
    {
      title: "Packs remaining",
      value: String(statistics.packsRemaining),
      subtitle:
        statistics.available.length > 0
          ? formatUnitQuantities(statistics.available)
          : undefined,
      color: colors.primary,
    },
    {
      title: "Available products",
      value: String(statistics.availableProducts),
      subtitle: `${statistics.activeBatches} active ${
        statistics.activeBatches === 1 ? "batch" : "batches"
      }`,
      color: colors.text,
    },
    {
      title: "Packs expiring soon",
      value: String(statistics.packsExpiringSoon),
      subtitle: "Next 3 days",
      color: "#D97706",
    },
    {
      title: "Expired packs",
      value: String(statistics.packsExpired),
      subtitle:
        statistics.expired.length > 0
          ? formatUnitQuantities(statistics.expired)
          : undefined,
      color: "#B91C1C",
    },
    {
      title: "Packs removed",
      value: String(statistics.packsRemoved),
      subtitle:
        statistics.removed.length > 0
          ? formatUnitQuantities(statistics.removed)
          : undefined,
      color: colors.muted,
    },
  ];

  function renderHistorySection(
    title: string,
    items: InventoryTransaction[],
    emptyMessage: string,
    showTypeBadge = false,
  ) {
    return (
      <View style={styles.historySection}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {title}
          </Text>

          <Text style={[styles.itemCount, { color: colors.muted }]}>
            {items.length} recent
          </Text>
        </View>

        {items.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {emptyMessage}
            </Text>
          </View>
        ) : (
          items.map((transaction) => {
            const meta = TRANSACTION_META[transaction.transaction_type];
            const netWeightLabel = formatNetWeight(
              transaction.net_weight,
              transaction.net_weight_unit,
            );

            return (
              <View
                key={transaction.id}
                style={[
                  styles.historyCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.historyHeaderRow}>
                  <Text style={[styles.itemName, { color: colors.text }]}>
                    {transaction.item_name}
                  </Text>

                  <Text style={[styles.deltaText, { color: meta.color }]}>
                    {meta.sign}
                    {formatPackCount(transaction.quantity, transaction.unit)}
                  </Text>
                </View>

                <View style={styles.historyDetails}>
                  <Text style={[styles.itemInfo, { color: colors.muted }]}>
                    {showTypeBadge ? `${meta.label} · ` : ""}
                    {transaction.category} · Expiry{" "}
                    {formatDateForDisplay(
                      parseDatabaseDate(transaction.expiry_date),
                    )}
                    {transaction.batch_code
                      ? ` · Batch ${transaction.batch_code}`
                      : ""}
                  </Text>

                  {netWeightLabel ? (
                    <Text style={[styles.itemInfo, { color: colors.muted }]}>
                      Net weight: {netWeightLabel} per {transaction.unit}
                    </Text>
                  ) : null}

                  {transaction.note ? (
                    <Text style={[styles.itemNote, { color: colors.muted }]}>
                      {transaction.note}
                    </Text>
                  ) : null}

                  <Text style={[styles.itemDate, { color: colors.muted }]}>
                    {new Date(transaction.occurred_at).toLocaleDateString(
                      "en-IN",
                      {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      },
                    )}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    );
  }

  return (
    <ScreenContainer>
      <SectionHeading
        title="Statistics"
        subtitle="Package-based totals from your pantry inventory and history"
      />

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.message, { color: colors.muted }]}>
            Loading statistics...
          </Text>
        </View>
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <>
          <View style={styles.grid}>
            {statisticCards.map((card) => (
              <View
                key={card.title}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.cardTitle, { color: colors.muted }]}>
                  {card.title}
                </Text>

                <Text style={[styles.cardValue, { color: card.color }]}>
                  {card.value}
                </Text>

                {card.subtitle ? (
                  <Text style={[styles.cardSubtitle, { color: colors.muted }]}>
                    {card.subtitle}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          <View style={styles.historySection}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Remaining by Category
              </Text>
            </View>
            {statistics.categorySummaries.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.emptyText, { color: colors.muted }]}>
                  No available inventory yet.
                </Text>
              </View>
            ) : (
              statistics.categorySummaries.map((entry) => (
                <View
                  key={entry.category}
                  style={[
                    styles.categoryQuantityRow,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryQuantityName,
                      { color: colors.text },
                    ]}
                  >
                    {entry.category}
                  </Text>
                  <Text
                    style={[
                      styles.categoryQuantityValue,
                      { color: colors.muted },
                    ]}
                  >
                    {formatUnitQuantities(entry.byUnit)}
                  </Text>
                </View>
              ))
            )}
          </View>

          {renderHistorySection(
            "Recently Consumed",
            consumedItems,
            "No consumed packages yet.",
          )}

          {renderHistorySection(
            "Recently Wasted",
            wastedItems,
            "No wasted packages yet.",
          )}

          {renderHistorySection(
            "Recent Inventory Activity",
            recentActivity,
            "No inventory transactions recorded yet.",
            true,
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 22,
  },
  card: {
    width: "48%",
    minHeight: 112,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  cardValue: {
    fontSize: 26,
    fontWeight: "800",
    lineHeight: 30,
  },
  cardSubtitle: {
    fontSize: 11,
  },
  historySection: {
    marginTop: 28,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  itemCount: {
    fontSize: 12,
  },
  historyCard: {
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
    gap: 6,
  },
  historyHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  historyDetails: {
    gap: 4,
  },
  itemName: {
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },
  deltaText: {
    fontSize: 14,
    fontWeight: "700",
  },
  itemInfo: {
    fontSize: 13,
  },
  itemNote: {
    fontSize: 12,
    fontStyle: "italic",
  },
  itemDate: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyCard: {
    padding: 20,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 13,
  },
  categoryQuantityRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    marginBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  categoryQuantityName: {
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  categoryQuantityValue: {
    fontSize: 13,
    textAlign: "right",
  },
  center: {
    alignItems: "center",
    marginTop: 70,
  },
  message: {
    marginTop: 12,
    fontSize: 14,
  },
  error: {
    color: "#DC2626",
    textAlign: "center",
    marginTop: 40,
  },
});

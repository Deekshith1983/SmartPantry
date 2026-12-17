import React, { useCallback, useState } from "react";

import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";

import type { PantryItem } from "../../models/pantryItem";

import {
  getPantryStatistics,
  getPantryItemsByStatus,
} from "../../repositories/pantryRepository";

type Statistics = {
  total: number;
  active: number;
  consumed: number;
  wasted: number;
};

export default function StatisticsScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();

  const [statistics, setStatistics] = useState<Statistics>({
    total: 0,
    active: 0,
    consumed: 0,
    wasted: 0,
  });

  const [consumedItems, setConsumedItems] = useState<PantryItem[]>([]);
  const [wastedItems, setWastedItems] = useState<PantryItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadStatistics() {
        try {
          setIsLoading(true);
          setError("");

          const [stats, consumed, wasted] = await Promise.all([
            getPantryStatistics(db),
            getPantryItemsByStatus(db, "consumed"),
            getPantryItemsByStatus(db, "wasted"),
          ]);

          if (isActive) {
            setStatistics(stats);
            setConsumedItems(consumed);
            setWastedItems(wasted);
          }
        } catch (err) {
          if (isActive) {
            setError(
              err instanceof Error ? err.message : "Unable to load statistics.",
            );
          }
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      }

      loadStatistics();

      return () => {
        isActive = false;
      };
    }, [db]),
  );

  const consumptionRate =
    statistics.total > 0
      ? Math.round((statistics.consumed / statistics.total) * 100)
      : 0;

  const wasteRate =
    statistics.total > 0
      ? Math.round((statistics.wasted / statistics.total) * 100)
      : 0;

  const statisticCards = [
    {
      title: "Total Groceries",
      value: statistics.total,
      color: colors.primary,
    },
    {
      title: "Active Groceries",
      value: statistics.active,
      color: "#2563EB",
    },
    {
      title: "Consumed",
      value: statistics.consumed,
      color: "#16A34A",
    },
    {
      title: "Wasted",
      value: statistics.wasted,
      color: "#DC2626",
    },
    {
      title: "Consumption Rate",
      value: `${consumptionRate}%`,
      color: "#16A34A",
    },
    {
      title: "Waste Rate",
      value: `${wasteRate}%`,
      color: "#DC2626",
    },
  ];

  function renderHistorySection(
    title: string,
    items: PantryItem[],
    emptyMessage: string,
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
          items.map((item) => (
            <View
              key={item.id}
              style={[
                styles.historyCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.historyDetails}>
                <Text style={[styles.itemName, { color: colors.text }]}>
                  {item.name}
                </Text>

                <Text style={[styles.itemInfo, { color: colors.muted }]}>
                  Quantity: {item.quantity} {item.unit}
                </Text>

                <Text style={[styles.itemInfo, { color: colors.muted }]}>
                  Category: {item.category}
                </Text>

                <Text style={[styles.itemDate, { color: colors.muted }]}>
                  Updated:{" "}
                  {new Date(item.updated_at).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    );
  }

  return (
    <ScreenContainer>
      <SectionHeading
        title="Statistics"
        subtitle="Understand your grocery consumption and food waste"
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
              </View>
            ))}
          </View>

          {renderHistorySection(
            "Recently Consumed",
            consumedItems,
            "No consumed groceries yet.",
          )}

          {renderHistorySection(
            "Recently Wasted",
            wastedItems,
            "No wasted groceries yet.",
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
    gap: 14,
    marginTop: 25,
  },
  card: {
    width: "47%",
    minHeight: 115,
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
    gap: 12,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  cardValue: {
    fontSize: 30,
    fontWeight: "700",
  },
  historySection: {
    marginTop: 30,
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
  },
  historyDetails: {
    gap: 5,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "700",
  },
  itemInfo: {
    fontSize: 13,
  },
  itemDate: {
    fontSize: 12,
    marginTop: 3,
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

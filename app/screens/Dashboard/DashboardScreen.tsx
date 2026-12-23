import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Image,
  Pressable,
} from "react-native";

import { useNavigation } from "@react-navigation/native";
import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";

import type {
  AggregatedPantryGroup,
  PantryInventoryStatistics,
} from "../../models/pantryItem";

import {
  getAggregatedPantryInventory,
  getPantryInventoryStatistics,
} from "../../repositories/pantryRepository";

import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";
import {
  formatNetWeight,
  formatPackCount,
} from "../../utils/inventoryUtils";
import { subscribeToPantryChanges } from "../../utils/pantryEvents";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";
import { useTheme } from "../../context/ThemeContext";

import type { CompositeNavigationProp } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { DrawerNavigationProp } from "@react-navigation/drawer";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type {
  TabParamList,
  DrawerParamList,
  RootStackParamList,
} from "../../navigation/types";

export default function DashboardScreen() {
  const { colors } = useTheme();
  const db = useSQLiteContext();

  const [groups, setGroups] = useState<AggregatedPantryGroup[]>([]);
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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  type DashboardNavigationProp = CompositeNavigationProp<
    BottomTabNavigationProp<TabParamList, "Dashboard">,
    CompositeNavigationProp<
      DrawerNavigationProp<DrawerParamList>,
      NativeStackNavigationProp<RootStackParamList>
    >
  >;

  const navigation = useNavigation<DashboardNavigationProp>();

  const loadDashboardData = useCallback(
    async (isActive: () => boolean = () => true) => {
      try {
        setIsLoading(true);
        setError("");

        const todayDate = new Date();
        const expiringThroughDate = new Date(todayDate);
        expiringThroughDate.setDate(expiringThroughDate.getDate() + 3);

        const [groupData, statsData] = await Promise.all([
          getAggregatedPantryInventory(db),
          getPantryInventoryStatistics(
            db,
            formatDateForDatabase(todayDate),
            formatDateForDatabase(expiringThroughDate),
          ),
        ]);

        if (isActive()) {
          setGroups(groupData);
          setStatistics(statsData);
        }
      } catch (err) {
        if (isActive()) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load Dashboard Data",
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

      void loadDashboardData(() => isActive);

      return () => {
        isActive = false;
      };
    }, [loadDashboardData]),
  );

  useEffect(() => {
    let isActive = true;
    const unsubscribe = subscribeToPantryChanges(() => {
      void loadDashboardData(() => isActive);
    });

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [loadDashboardData]);

  const today = formatDateForDatabase(new Date());

  const threeDaysLater = new Date();
  threeDaysLater.setDate(threeDaysLater.getDate() + 3);

  const threeDaysLaterString = formatDateForDatabase(threeDaysLater);

  const items = groups.flatMap((group) => group.batches);

  const totalProducts = statistics.availableProducts;

  const expiredCount = groups.filter((group) =>
    group.batches.some((batch) => batch.expiry_date < today),
  ).length;

  const expiringSoonCount = groups.filter((group) =>
    group.batches.some(
      (batch) =>
        batch.expiry_date >= today &&
        batch.expiry_date <= threeDaysLaterString,
    ),
  ).length;

  const safeCount = groups.filter((group) =>
    group.batches.every((batch) => batch.expiry_date > threeDaysLaterString),
  ).length;

  const expiredItems = items.filter((item) => item.expiry_date < today);

  const upcomingItems = items
    .filter(
      (item) =>
        item.expiry_date >= today && item.expiry_date <= threeDaysLaterString,
    )
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

  function getExpiryMessage(expiryDate: string): string {
    if (expiryDate === today) {
      return "Expires today";
    }

    const difference = Math.round(
      (parseDatabaseDate(expiryDate).getTime() -
        parseDatabaseDate(today).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    if (difference === 1) {
      return "Expires tomorrow";
    }

    return `Expires in ${difference} days`;
  }

  return (
    <ScreenContainer>
      <SectionHeading
        title="Good Day"
        subtitle="Welcome to your Smart Pantry. Let's reduce food waste together."
      />
      {isLoading && (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={{ marginVertical: 20 }}
        />
      )}

      {error ? (
        <Text style={{ color: "#DC2626", marginVertical: 12 }}>{error}</Text>
      ) : null}
      <View style={styles.quickActions}>
        <AppButton
          title="+ Add Grocery"
          onPress={() => navigation.navigate("AddGrocery")}
        />

        <AppButton
          title="View My Pantry"
          onPress={() => navigation.navigate("Pantry")}
        />
      </View>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Pantry Overview
      </Text>

      <View style={styles.cardGrid}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={styles.cardIcon}>📦</Text>

          <Text style={[styles.number, { color: colors.primary }]}>
            {totalProducts}
          </Text>

          <Text style={{ color: colors.muted }}>Available Products</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
            {statistics.packsRemaining}{" "}
            {statistics.packsRemaining === 1 ? "pack" : "packs"} total
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={styles.cardIcon}>⚠️</Text>

          <Text style={[styles.number, { color: "#DC5555" }]}>
            {expiredCount}
          </Text>

          <Text style={{ color: colors.muted }}>Expired Products</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
            {statistics.packsExpired}{" "}
            {statistics.packsExpired === 1 ? "pack" : "packs"}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={styles.cardIcon}>⏰</Text>

          <Text style={[styles.number, { color: "#D97706" }]}>
            {expiringSoonCount}
          </Text>

          <Text style={{ color: colors.muted }}>Expiring Soon</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
            {statistics.packsExpiringSoon}{" "}
            {statistics.packsExpiringSoon === 1 ? "pack" : "packs"}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={styles.cardIcon}>✅</Text>

          <Text style={[styles.number, { color: "#16A34A" }]}>{safeCount}</Text>

          <Text style={{ color: colors.muted }}>Safe Products</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
            {statistics.activeBatches} active{" "}
            {statistics.activeBatches === 1 ? "batch" : "batches"}
          </Text>
        </View>
      </View>
      <View style={styles.expiredSection}>
        <View style={styles.expiredHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Expired Groceries
          </Text>

          <Text style={styles.expiredCount}>{expiredItems.length} items</Text>
        </View>

        {expiredItems.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No expired groceries. Great job keeping your pantry fresh!
            </Text>
          </View>
        ) : (
          expiredItems.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.expiredCard, { backgroundColor: colors.surface }]}
              onPress={() =>
                navigation.navigate("AddGrocery", {
                  itemId: item.id,
                })
              }
            >
              {item.photo_uri ? (
                <Image
                  source={{ uri: item.photo_uri }}
                  style={styles.expiredPhoto}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={[
                    styles.expiredPhotoFallback,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <Text style={{ color: colors.muted, fontSize: 10 }}>
                    No Photo
                  </Text>
                </View>
              )}

              <View style={styles.expiredDetails}>
                <Text style={[styles.expiredName, { color: colors.text }]}>
                  {item.name}
                </Text>

                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  Quantity: {formatPackCount(item.quantity, item.unit)}
                  {formatNetWeight(item.net_weight, item.net_weight_unit)
                    ? ` · ${formatNetWeight(item.net_weight, item.net_weight_unit)} per ${item.unit}`
                    : ""}
                </Text>

                <Text style={styles.expiredDate}>
                  Expired:{" "}
                  {formatDateForDisplay(parseDatabaseDate(item.expiry_date))}
                </Text>
              </View>

              <Text style={styles.expiredBadge}>Expired</Text>
            </Pressable>
          ))
        )}
      </View>
      <View style={styles.upcomingSection}>
        <View style={styles.upcomingHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Upcoming Expiry
          </Text>

          <Text style={styles.upcomingCount}>{upcomingItems.length} items</Text>
        </View>

        {upcomingItems.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No groceries are expiring in the next three days.
            </Text>
          </View>
        ) : (
          upcomingItems.map((item) => {
            const expiryMessage = getExpiryMessage(item.expiry_date);

            return (
              <Pressable
                key={item.id}
                style={[
                  styles.upcomingCard,
                  { backgroundColor: colors.surface },
                ]}
                onPress={() =>
                  navigation.navigate("AddGrocery", {
                    itemId: item.id,
                  })
                }
              >
                {item.photo_uri ? (
                  <Image
                    source={{ uri: item.photo_uri }}
                    style={styles.upcomingPhoto}
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    style={[
                      styles.upcomingPhotoFallback,
                      { backgroundColor: colors.background },
                    ]}
                  >
                    <Text style={{ color: colors.muted, fontSize: 10 }}>
                      No Photo
                    </Text>
                  </View>
                )}

                <View style={styles.upcomingDetails}>
                  <Text style={[styles.upcomingName, { color: colors.text }]}>
                    {item.name}
                  </Text>

                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    Quantity: {formatPackCount(item.quantity, item.unit)}
                    {formatNetWeight(item.net_weight, item.net_weight_unit)
                      ? ` · ${formatNetWeight(item.net_weight, item.net_weight_unit)} per ${item.unit}`
                      : ""}
                  </Text>

                  <Text style={styles.upcomingDate}>
                    {formatDateForDisplay(parseDatabaseDate(item.expiry_date))}
                  </Text>
                </View>

                <View style={styles.upcomingBadge}>
                  <Text style={styles.upcomingBadgeText}>{expiryMessage}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 19,
    fontWeight: "700",
    marginTop: 32,
    marginBottom: 16,
  },

  cardRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },

  card: {
    width: "48%",
    padding: 18,
    borderRadius: 16,
  },

  number: {
    fontSize: 30,
    fontWeight: "bold",
    marginBottom: 6,
  },
  cardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 12,
  },

  footer: {
    textAlign: "center",
    marginTop: 28,
    fontSize: 14,
  },
  cardIcon: {
    fontSize: 24,
    marginBottom: 10,
  },
  expiredSection: {
    marginTop: 28,
  },

  expiredHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  expiredCount: {
    color: "#DC5555",
    fontSize: 13,
    fontWeight: "600",
  },

  expiredCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
    gap: 12,
  },

  expiredPhoto: {
    width: 65,
    height: 65,
    borderRadius: 9,
  },

  expiredPhotoFallback: {
    width: 65,
    height: 65,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  expiredDetails: {
    flex: 1,
    gap: 5,
  },

  expiredName: {
    fontSize: 15,
    fontWeight: "700",
  },

  expiredDate: {
    color: "#DC5555",
    fontSize: 12,
    fontWeight: "600",
  },

  expiredBadge: {
    color: "#DC5555",
    fontSize: 11,
    fontWeight: "700",
  },

  emptyCard: {
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
  },

  emptyText: {
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
  },
  upcomingSection: {
    marginTop: 20,
    marginBottom: 30,
  },

  upcomingHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  upcomingCount: {
    color: "#D97706",
    fontSize: 13,
    fontWeight: "600",
  },

  upcomingCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
    gap: 12,
  },

  upcomingPhoto: {
    width: 65,
    height: 65,
    borderRadius: 9,
  },

  upcomingPhotoFallback: {
    width: 65,
    height: 65,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  upcomingDetails: {
    flex: 1,
    gap: 5,
  },

  upcomingName: {
    fontSize: 15,
    fontWeight: "700",
  },

  upcomingDate: {
    color: "#D97706",
    fontSize: 12,
    fontWeight: "600",
  },

  upcomingBadge: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },

  upcomingBadgeText: {
    color: "#92400E",
    fontSize: 10,
    fontWeight: "700",
  },
  quickActions: {
    gap: 12,
  },
});

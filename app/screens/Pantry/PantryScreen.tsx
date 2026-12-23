import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import { useFocusEffect, useNavigation } from "@react-navigation/native";

import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { useSQLiteContext } from "expo-sqlite";

import QuantityActionModal, {
  type QuantityActionMode,
} from "../../components/common/QuantityActionModal";
import { useTheme } from "../../context/ThemeContext";
import type {
  AggregatedPantryGroup,
  PantryItem,
} from "../../models/pantryItem";
import type { RootStackParamList } from "../../navigation/types";
import {
  consumePantryItem,
  deletePantryItem,
  getAggregatedPantryInventory,
  removePantryItemQuantity,
  wastePantryItem,
} from "../../repositories/pantryRepository";
import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";
import { formatNetWeight, formatPackCount } from "../../utils/inventoryUtils";
import { subscribeToPantryChanges } from "../../utils/pantryEvents";

const categories = [
  "All",
  "Fruits",
  "Vegetables",
  "Dairy",
  "Meat & Seafood",
  "Grains & Bakery",
  "Beverages",
  "Snacks",
  "Frozen",
  "Other",
];

const expiryFilters = ["All", "Expired", "Expiring Soon", "Safe"];
const sortOptions = [
  "Recently Added",
  "Name",
  "Expiry Date",
  "Purchase Date",
];

type ActionModalState = {
  visible: boolean;
  mode: QuantityActionMode;
  batch: PantryItem | null;
};

export default function PantryScreen() {
  const db = useSQLiteContext();

  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const { colors } = useTheme();

  const [groups, setGroups] = useState<AggregatedPantryGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedExpiry, setSelectedExpiry] = useState("All");
  const [sortBy, setSortBy] = useState("Recently Added");
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<number, boolean>
  >({});
  const [actionModal, setActionModal] = useState<ActionModalState>({
    visible: false,
    mode: "consume",
    batch: null,
  });

  const loadPantry = useCallback(
    async (isActive: () => boolean = () => true) => {
      try {
        setIsLoading(true);
        setError("");

        const data = await getAggregatedPantryInventory(db);

        if (isActive()) {
          setGroups(data);
        }
      } catch (err) {
        if (isActive()) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load pantry items.",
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

      void loadPantry(() => isActive);

      return () => {
        isActive = false;
      };
    }, [loadPantry]),
  );

  useEffect(() => {
    let isActive = true;
    const unsubscribe = subscribeToPantryChanges(() => {
      void loadPantry(() => isActive);
    });

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [loadPantry]);

  const today = formatDateForDatabase(new Date());

  const threeDaysLater = new Date();
  threeDaysLater.setDate(threeDaysLater.getDate() + 3);
  const threeDaysLaterString = formatDateForDatabase(threeDaysLater);

  const visibleGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered: AggregatedPantryGroup[] = [];

    for (const group of groups) {
      if (selectedCategory !== "All" && group.category !== selectedCategory) {
        continue;
      }

      if (query && !group.name.toLowerCase().includes(query)) {
        continue;
      }

      const matchingBatches = group.batches
        .filter((batch) => {
          if (selectedExpiry === "Expired") {
            return batch.expiry_date < today;
          }
          if (selectedExpiry === "Expiring Soon") {
            return (
              batch.expiry_date >= today &&
              batch.expiry_date <= threeDaysLaterString
            );
          }
          if (selectedExpiry === "Safe") {
            return batch.expiry_date > threeDaysLaterString;
          }
          return true;
        })
        .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

      if (matchingBatches.length === 0) {
        continue;
      }

      const totalQuantity = matchingBatches.reduce(
        (sum, b) => sum + Math.round(b.quantity),
        0,
      );
      const representativePhoto =
        matchingBatches.find((b) => b.photo_uri)?.photo_uri ?? group.photo_uri;

      filtered.push({
        ...group,
        total_quantity: totalQuantity,
        batch_count: matchingBatches.length,
        earliest_expiry_date: matchingBatches[0].expiry_date,
        latest_added_at: matchingBatches.reduce(
          (latest, b) => (b.created_at > latest ? b.created_at : latest),
          matchingBatches[0].created_at,
        ),
        earliest_purchase_date: matchingBatches.reduce(
          (earliest, b) =>
            b.purchase_date < earliest ? b.purchase_date : earliest,
          matchingBatches[0].purchase_date,
        ),
        photo_uri: representativePhoto,
        batches: matchingBatches,
      });
    }

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case "Name":
          return a.name.localeCompare(b.name);
        case "Expiry Date":
          return a.earliest_expiry_date.localeCompare(b.earliest_expiry_date);
        case "Purchase Date":
          return a.earliest_purchase_date.localeCompare(
            b.earliest_purchase_date,
          );
        case "Recently Added":
        default:
          return b.latest_added_at.localeCompare(a.latest_added_at);
      }
    });
  }, [
    groups,
    searchQuery,
    selectedCategory,
    selectedExpiry,
    sortBy,
    today,
    threeDaysLaterString,
  ]);

  const totalProductsCount = groups.length;
  const totalPacksCount = groups.reduce(
    (sum, group) => sum + group.total_quantity,
    0,
  );

  function openAddScreen() {
    navigation.navigate("AddGrocery");
  }

  function openEditScreen(item: PantryItem) {
    navigation.navigate("AddGrocery", {
      itemId: item.id,
    });
  }

  function openQuantityAction(batch: PantryItem, mode: QuantityActionMode) {
    setActionModal({ visible: true, mode, batch });
  }

  function closeQuantityAction() {
    setActionModal((previous) => ({ ...previous, visible: false }));
  }

  async function handleConfirmQuantityAction(
    quantity: number,
    removeEntireBatch?: boolean,
  ) {
    const batch = actionModal.batch;
    if (!batch) {
      return;
    }

    const netWeightLabel = formatNetWeight(
      batch.net_weight,
      batch.net_weight_unit,
    );
    const weightNote = netWeightLabel
      ? ` Net weight per ${batch.unit} remains ${netWeightLabel}.`
      : "";

    if (actionModal.mode === "consume") {
      const remaining = await consumePantryItem(db, batch.id, quantity);
      Alert.alert(
        "Consumed",
        `Consumed: ${formatPackCount(quantity, batch.unit)}. Remaining: ${formatPackCount(remaining, batch.unit)}.${weightNote}`,
      );
      return;
    }

    if (actionModal.mode === "waste") {
      const remaining = await wastePantryItem(db, batch.id, quantity);
      Alert.alert(
        "Waste Recorded",
        `Wasted: ${formatPackCount(quantity, batch.unit)}. Remaining: ${formatPackCount(remaining, batch.unit)}.${weightNote}`,
      );
      return;
    }

    if (removeEntireBatch) {
      await deletePantryItem(db, batch.id);
      Alert.alert(
        "Batch Removed",
        `Removed ${formatPackCount(batch.quantity, batch.unit)} of ${batch.name}.`,
      );
    } else {
      const remaining = await removePantryItemQuantity(db, batch.id, quantity);
      Alert.alert(
        "Packages Removed",
        `Removed: ${formatPackCount(quantity, batch.unit)}. Remaining: ${formatPackCount(remaining, batch.unit)}.${weightNote}`,
      );
    }
  }

  function getExpiryStatus(expiryDate: string) {
    if (expiryDate < today) {
      return {
        label: "Expired",
        bg: "#FEE2E2",
        text: "#B91C1C",
      };
    }

    if (expiryDate <= threeDaysLaterString) {
      return {
        label: "Expiring Soon",
        bg: "#FEF3C7",
        text: "#92400E",
      };
    }

    return {
      label: "Safe",
      bg: "#DCFCE7",
      text: "#15803D",
    };
  }

  function toggleGroupExpanded(productId: number) {
    setCollapsedGroups((previous) => ({
      ...previous,
      [productId]: !previous[productId],
    }));
  }

  const styles = createStyles(colors);

  function renderItem({ item }: { item: AggregatedPantryGroup }) {
    const isMultiBatch = item.batch_count > 1;
    const isCollapsed = isMultiBatch && Boolean(collapsedGroups[item.product_id]);
    const status = getExpiryStatus(item.earliest_expiry_date);
    const netWeightLabel = formatNetWeight(
      item.net_weight,
      item.net_weight_unit,
    );

    return (
      <View style={styles.inventoryCard}>
        <Pressable
          style={styles.groupHeader}
          onPress={
            isMultiBatch ? () => toggleGroupExpanded(item.product_id) : undefined
          }
          disabled={!isMultiBatch}
        >
          {item.photo_uri ? (
            <Image
              source={{ uri: item.photo_uri }}
              style={styles.itemPhoto}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.photoFallback}>
              <Text style={styles.photoFallbackText}>No Photo</Text>
            </View>
          )}

          <View style={styles.itemDetails}>
            <Text style={styles.itemName}>{item.name}</Text>

            <Text style={styles.itemInfo}>{item.category}</Text>

            <Text style={styles.expiryLabel}>
              Expiry date:{" "}
              {formatDateForDisplay(
                parseDatabaseDate(item.earliest_expiry_date),
              )}
            </Text>

            <Text style={styles.quantityDisplay}>
              Quantity: {Math.round(item.total_quantity)}
            </Text>

            {netWeightLabel ? (
              <Text style={styles.netWeightText}>
                Net weight: {netWeightLabel} per {item.unit}
              </Text>
            ) : null}

            <View style={styles.metaRow}>
              <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
                <Text style={[styles.statusBadgeText, { color: status.text }]}>
                  {status.label}
                </Text>
              </View>

              {isMultiBatch && (
                <View style={styles.batchBadge}>
                  <Text style={styles.batchBadgeText}>
                    {item.batch_count} batches {isCollapsed ? "▸" : "▾"}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>

        {!isCollapsed &&
          item.batches.map((batch) => {
            const batchStatus = getExpiryStatus(batch.expiry_date);

            return (
              <View key={batch.id} style={styles.batchRow}>
                {(isMultiBatch || batch.batch_code) && (
                  <View style={styles.batchInfo}>
                    {isMultiBatch ? (
                      <Text style={[styles.expiry, { color: batchStatus.text }]}>
                        {formatPackCount(batch.quantity, batch.unit)} · Expiry
                        date:{" "}
                        {formatDateForDisplay(
                          parseDatabaseDate(batch.expiry_date),
                        )}
                        {batch.batch_code ? ` · Batch ${batch.batch_code}` : ""}
                      </Text>
                    ) : (
                      <Text style={styles.batchPurchaseDate}>
                        Batch {batch.batch_code}
                      </Text>
                    )}
                  </View>
                )}

                <View style={styles.batchControls}>
                  <Pressable
                    style={styles.consumedButton}
                    onPress={() => openQuantityAction(batch, "consume")}
                  >
                    <Text style={styles.statusButtonText}>Consume</Text>
                  </Pressable>

                  <Pressable
                    style={styles.wastedButton}
                    onPress={() => openQuantityAction(batch, "waste")}
                  >
                    <Text style={styles.statusButtonText}>Waste</Text>
                  </Pressable>

                  <Pressable
                    style={styles.editButton}
                    onPress={() => openEditScreen(batch)}
                  >
                    <Text style={styles.editButtonText}>Edit</Text>
                  </Pressable>

                  <Pressable
                    style={styles.deleteButton}
                    onPress={() => openQuantityAction(batch, "remove")}
                  >
                    <Text style={styles.deleteButtonText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <FlatList
        data={visibleGroups}
        keyExtractor={(item) => String(item.product_id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View>
                <Text style={styles.heading}>My Pantry</Text>

                <Text style={styles.subtitle}>
                  {totalProductsCount}{" "}
                  {totalProductsCount === 1 ? "product" : "products"} ·{" "}
                  {totalPacksCount}{" "}
                  {totalPacksCount === 1 ? "pack" : "packs"} in stock
                </Text>
              </View>

              <Pressable style={styles.addButton} onPress={openAddScreen}>
                <Text style={styles.addButtonText}>+ Add Grocery</Text>
              </Pressable>
            </View>

            <View style={styles.searchContainer}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search groceries..."
                placeholderTextColor={colors.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <View style={styles.categorySection}>
              <Text style={styles.filterHeading}>Filter by category</Text>

              <FlatList
                horizontal
                data={categories}
                keyExtractor={(item) => item}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryList}
                renderItem={({ item }) => {
                  const isSelected = selectedCategory === item;

                  return (
                    <Pressable
                      style={[
                        styles.categoryChip,
                        isSelected && styles.selectedCategoryChip,
                      ]}
                      onPress={() => setSelectedCategory(item)}
                    >
                      <Text
                        style={[
                          styles.categoryText,
                          isSelected && styles.selectedCategoryText,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
            <View style={styles.expirySection}>
              <Text style={styles.filterHeading}>Filter by expiry status</Text>

              <FlatList
                horizontal
                data={expiryFilters}
                keyExtractor={(item) => item}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryList}
                renderItem={({ item }) => {
                  const isSelected = selectedExpiry === item;

                  return (
                    <Pressable
                      style={[
                        styles.categoryChip,
                        isSelected && styles.selectedCategoryChip,
                      ]}
                      onPress={() => setSelectedExpiry(item)}
                    >
                      <Text
                        style={[
                          styles.categoryText,
                          isSelected && styles.selectedCategoryText,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
            <View style={styles.sortSection}>
              <Text style={styles.filterHeading}>Sort groceries by</Text>

              <FlatList
                horizontal
                data={sortOptions}
                keyExtractor={(item) => item}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryList}
                renderItem={({ item }) => {
                  const isSelected = sortBy === item;

                  return (
                    <Pressable
                      style={[
                        styles.categoryChip,
                        isSelected && styles.selectedCategoryChip,
                      ]}
                      onPress={() => setSortBy(item)}
                    >
                      <Text
                        style={[
                          styles.categoryText,
                          isSelected && styles.selectedCategoryText,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? undefined : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>
                {searchQuery.trim() ||
                selectedCategory !== "All" ||
                selectedExpiry !== "All"
                  ? "No groceries found"
                  : "Your pantry is empty"}
              </Text>

              <Text style={styles.emptyDescription}>
                {searchQuery.trim() ||
                selectedCategory !== "All" ||
                selectedExpiry !== "All"
                  ? "No groceries match your current search and filters. Try changing them."
                  : "Add your first grocery to start managing your packaged inventory."}
              </Text>

              {!searchQuery.trim() &&
                selectedCategory === "All" &&
                selectedExpiry === "All" && (
                  <Pressable style={styles.addButton} onPress={openAddScreen}>
                    <Text style={styles.addButtonText}>
                      Add Your First Grocery
                    </Text>
                  </Pressable>
                )}
            </View>
          )
        }
        ListFooterComponent={
          error ? <Text style={styles.errorText}>{error}</Text> : undefined
        }
      />

      {isLoading && groups.length === 0 && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading pantry...</Text>
        </View>
      )}

      <QuantityActionModal
        visible={actionModal.visible}
        mode={actionModal.mode}
        batch={actionModal.batch}
        onClose={closeQuantityAction}
        onConfirm={handleConfirmQuantityAction}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: {
  background: string;
  surface: string;
  text: string;
  muted: string;
  primary: string;
  border: string;
  tabInactive: string;
}) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    listContent: {
      padding: 18,
      paddingBottom: 35,
      flexGrow: 1,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 12,
      marginBottom: 20,
    },
    heading: {
      fontSize: 24,
      fontWeight: "700",
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.muted,
      marginTop: 4,
    },
    addButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 9,
    },
    addButtonText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "600",
    },
    itemPhoto: {
      width: 72,
      height: 72,
      borderRadius: 10,
      backgroundColor: colors.border,
    },
    photoFallback: {
      width: 72,
      height: 72,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    photoFallbackText: {
      fontSize: 10,
      color: colors.muted,
    },
    inventoryCard: {
      padding: 14,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
      gap: 12,
    },
    groupHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    itemDetails: {
      flex: 1,
      gap: 3,
    },
    itemName: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.text,
    },
    itemInfo: {
      fontSize: 13,
      color: colors.muted,
    },
    expiryLabel: {
      fontSize: 13,
      color: colors.muted,
      marginTop: 2,
    },
    quantityDisplay: {
      fontSize: 20,
      fontWeight: "800",
      color: colors.text,
      marginTop: 4,
    },
    netWeightText: {
      fontSize: 12,
      color: colors.muted,
    },
    metaRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
      marginTop: 6,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: "700",
    },
    batchBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    batchBadgeText: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.muted,
    },
    batchRow: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
      gap: 10,
    },
    batchInfo: {
      flex: 1,
      gap: 3,
    },
    expiry: {
      fontSize: 13,
      fontWeight: "600",
    },
    batchPurchaseDate: {
      fontSize: 12,
      color: colors.muted,
    },
    batchControls: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    editButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },
    editButtonText: {
      color: "#FFFFFF",
      fontWeight: "600",
      fontSize: 12,
    },
    deleteButton: {
      borderWidth: 1,
      borderColor: "#DC2626",
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 7,
      alignItems: "center",
    },
    deleteButtonText: {
      color: "#DC2626",
      fontWeight: "600",
      fontSize: 12,
    },
    consumedButton: {
      backgroundColor: "#16A34A",
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },
    wastedButton: {
      backgroundColor: "#DC2626",
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },
    statusButtonText: {
      color: "#FFFFFF",
      fontWeight: "600",
      fontSize: 12,
    },
    emptyContainer: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 25,
      paddingVertical: 60,
      gap: 12,
    },
    emptyTitle: {
      fontSize: 19,
      fontWeight: "700",
      color: colors.text,
      textAlign: "center",
    },
    emptyDescription: {
      fontSize: 14,
      color: colors.muted,
      textAlign: "center",
      lineHeight: 21,
    },
    loadingContainer: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
    },
    loadingText: {
      color: colors.text,
      marginTop: 10,
    },
    errorText: {
      color: "#DC2626",
      textAlign: "center",
      padding: 12,
    },
    searchContainer: {
      marginBottom: 18,
    },
    searchInput: {
      height: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 15,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    categorySection: {
      marginBottom: 18,
    },
    filterHeading: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 10,
    },
    categoryList: {
      gap: 8,
    },
    categoryChip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    selectedCategoryChip: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    categoryText: {
      fontSize: 13,
      color: colors.text,
      fontWeight: "500",
    },
    selectedCategoryText: {
      color: "#FFFFFF",
    },
    expirySection: {
      marginBottom: 18,
    },
    sortSection: {
      marginBottom: 18,
    },
  });
}

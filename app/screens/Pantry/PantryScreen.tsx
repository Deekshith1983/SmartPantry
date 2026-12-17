import React, { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  TextInput,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import { useFocusEffect, useNavigation } from "@react-navigation/native";

import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { useSQLiteContext } from "expo-sqlite";

import { useTheme } from "../../context/ThemeContext";

import type { RootStackParamList } from "../../navigation/types";

import type { PantryItem } from "../../models/pantryItem";

import {
  deletePantryItem,
  getPantryItems,
  updatePantryItem,
} from "../../repositories/pantryRepository";

import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";
import { subscribeToPantryChanges } from "../../utils/pantryEvents";

export default function PantryScreen() {
  const db = useSQLiteContext();

  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const { colors } = useTheme();

  const [items, setItems] = useState<PantryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedExpiry, setSelectedExpiry] = useState("All");
  const [sortBy, setSortBy] = useState("Recently Added");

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

  const loadPantry = useCallback(
    async (isActive: () => boolean = () => true) => {
      try {
        setIsLoading(true);
        setError("");

        const data = await getPantryItems(db);

        if (isActive()) {
          setItems(data);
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

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.name
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());

    const matchesCategory =
      selectedCategory === "All" || item.category === selectedCategory;

    const expiryDate = item.expiry_date;

    let matchesExpiry = true;

    if (selectedExpiry === "Expired") {
      matchesExpiry = expiryDate < today;
    } else if (selectedExpiry === "Expiring Soon") {
      matchesExpiry = expiryDate >= today && expiryDate <= threeDaysLaterString;
    } else if (selectedExpiry === "Safe") {
      matchesExpiry = expiryDate > threeDaysLaterString;
    }

    return matchesSearch && matchesCategory && matchesExpiry;
  });

  const sortedItems = [...filteredItems].sort((a, b) => {
    switch (sortBy) {
      case "Name":
        return a.name.localeCompare(b.name);

      case "Expiry Date":
        return a.expiry_date.localeCompare(b.expiry_date);

      case "Purchase Date":
        return a.purchase_date.localeCompare(b.purchase_date);

      case "Recently Added":
      default:
        return b.created_at.localeCompare(a.created_at);
    }
  });

  function openAddScreen() {
    navigation.navigate("AddGrocery");
  }

  function openEditScreen(item: PantryItem) {
    navigation.navigate("AddGrocery", {
      itemId: item.id,
    });
  }

  function confirmDelete(item: PantryItem) {
    Alert.alert(
      "Delete Grocery",
      `Are you sure you want to delete ${item.name}?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deletePantryItem(db, item.id);

              setItems((previous) =>
                previous.filter((current) => current.id !== item.id),
              );
            } catch (err) {
              Alert.alert(
                "Error",
                err instanceof Error
                  ? err.message
                  : "Unable to delete grocery.",
              );
            }
          },
        },
      ],
    );
  }

  function confirmStatusChange(
    item: PantryItem,
    status: "consumed" | "wasted",
  ) {
    const action = status === "consumed" ? "Consumed" : "Wasted";

    Alert.alert(
      `Mark as ${action}`,
      `Are you sure you want to mark ${item.name} as ${action.toLowerCase()}?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: `Mark ${action}`,
          onPress: async () => {
            try {
              await updatePantryItem(db, item.id, { status });

              setItems((previous) =>
                previous.filter((current) => current.id !== item.id),
              );

              Alert.alert(
                "Success",
                `${item.name} marked as ${action.toLowerCase()}.`,
              );
            } catch (err) {
              Alert.alert(
                "Error",
                err instanceof Error
                  ? err.message
                  : "Unable to update grocery status.",
              );
            }
          },
        },
      ],
    );
  }

  const styles = createStyles(colors);

  function renderItem({ item }: { item: PantryItem }) {
    return (
      <View style={styles.card}>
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

          <Text style={styles.itemInfo}>
            Quantity: {item.quantity} {item.unit}
          </Text>

          <Text style={styles.itemInfo}>Category: {item.category}</Text>

          <Text style={styles.expiry}>
            Expires: {formatDateForDisplay(parseDatabaseDate(item.expiry_date))}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            style={styles.editButton}
            onPress={() => openEditScreen(item)}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>

          <Pressable
            style={styles.consumedButton}
            onPress={() => confirmStatusChange(item, "consumed")}
          >
            <Text style={styles.statusButtonText}>Consumed</Text>
          </Pressable>

          <Pressable
            style={styles.wastedButton}
            onPress={() => confirmStatusChange(item, "wasted")}
          >
            <Text style={styles.statusButtonText}>Wasted</Text>
          </Pressable>

          <Pressable
            style={styles.deleteButton}
            onPress={() => confirmDelete(item)}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <FlatList
        data={sortedItems}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View>
                <Text style={styles.heading}>My Pantry</Text>

                <Text style={styles.subtitle}>
                  {items.length} active grocery items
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
                  : "Add your first grocery to start managing your food inventory."}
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

      {isLoading && items.length === 0 && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading pantry...</Text>
        </View>
      )}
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
      width: 76,
      height: 76,
      borderRadius: 10,
      backgroundColor: colors.border,
    },

    photoFallback: {
      width: 76,
      height: 76,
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
    card: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
      padding: 16,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    itemDetails: {
      flex: 1,
      gap: 5,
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
    expiry: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.primary,
      marginTop: 3,
    },
    actions: {
      gap: 8,
    },
    editButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 15,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },
    editButtonText: {
      color: "#FFFFFF",
      fontWeight: "600",
    },
    deleteButton: {
      borderWidth: 1,
      borderColor: "#DC2626",
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 7,
      alignItems: "center",
    },
    deleteButtonText: {
      color: "#DC2626",
      fontWeight: "600",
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
    consumedButton: {
      backgroundColor: "#16A34A",
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },

    wastedButton: {
      backgroundColor: "#DC2626",
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 7,
      alignItems: "center",
    },

    statusButtonText: {
      color: "#FFFFFF",
      fontWeight: "600",
      fontSize: 12,
    },
  });
}

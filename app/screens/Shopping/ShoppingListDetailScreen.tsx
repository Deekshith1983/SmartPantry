import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Pressable,
  Alert,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import QuantityStepper from "../../components/common/QuantityStepper";
import { useTheme } from "../../context/ThemeContext";
import type { RootStackParamList } from "../../navigation/types";
import type { ShoppingListItem } from "../../models/shoppingList";

import { formatDateForDatabase } from "../../utils/dateUtils";
import {
  PACKAGE_UNITS,
  formatPackCount,
  parsePackageQuantity,
} from "../../utils/inventoryUtils";

import {
  getShoppingListItems,
  addShoppingListItem,
  updateShoppingListItem,
  deleteShoppingListItem,
  updateShoppingItemPurchased,
  movePurchasedShoppingItemToPantry,
} from "../../repositories/shoppingRepository";

type Props = NativeStackScreenProps<RootStackParamList, "ShoppingListDetail">;

const unitOptions: string[] = [...PACKAGE_UNITS];

const categoryOptions = [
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

export default function ShoppingListDetailScreen({ route }: Props) {
  const { listId, listName } = route.params;

  const db = useSQLiteContext();
  const { colors } = useTheme();

  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pack");
  const [category, setCategory] = useState("Other");

  const [editingItemId, setEditingItemId] = useState<number | null>(null);

  const [showExpiryPicker, setShowExpiryPicker] = useState(false);
  const [pendingPurchaseItemId, setPendingPurchaseItemId] = useState<
    number | null
  >(null);

  const [expiryDate, setExpiryDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return date;
  });

  const loadItems = useCallback(async () => {
    try {
      setError("");

      const result = await getShoppingListItems(db, listId);
      setItems(result);
    } catch (err) {
      console.error("Failed to load shopping list items:", err);
      setError("Unable to load shopping list items.");
    } finally {
      setIsLoading(false);
    }
  }, [db, listId]);

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      loadItems();
    }, [loadItems]),
  );

  const resetForm = () => {
    setName("");
    setQuantity("1");
    setUnit("pack");
    setCategory("Other");
    setEditingItemId(null);
  };

  const adjustQuantity = (delta: number) => {
    const current = Number(quantity);
    const base =
      Number.isFinite(current) && current >= 1 ? Math.floor(current) : 1;
    setQuantity(String(Math.max(1, base + delta)));
  };

  const handleAddOrUpdateItem = async () => {
    const trimmedName = name.trim();
    const parsedQuantity = parsePackageQuantity(quantity);

    if (!trimmedName) {
      Alert.alert("Validation", "Please enter a grocery name.");
      return;
    }

    if (parsedQuantity === null) {
      Alert.alert(
        "Validation",
        "Please enter a whole number of packages (minimum 1).",
      );
      return;
    }

    const isEditing = editingItemId !== null;

    try {
      setIsSaving(true);

      const itemData = {
        list_id: listId,
        name: trimmedName,
        quantity: parsedQuantity,
        unit,
        category,
      };

      if (isEditing) {
        await updateShoppingListItem(db, editingItemId!, itemData);
      } else {
        await addShoppingListItem(db, itemData);
      }

      resetForm();
      await loadItems();

      Alert.alert(
        "Success",
        isEditing
          ? "Shopping item updated successfully."
          : "Shopping item added successfully.",
      );
    } catch (err) {
      console.error("Failed to save shopping item:", err);
      Alert.alert("Error", "Unable to save shopping item.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditItem = (item: ShoppingListItem) => {
    setEditingItemId(item.id);
    setName(item.name);
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setCategory(item.category);
  };

  const handleDeleteItem = (item: ShoppingListItem) => {
    Alert.alert(
      "Delete Shopping Item",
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
              await deleteShoppingListItem(db, item.id);

              if (editingItemId === item.id) {
                resetForm();
              }

              await loadItems();

              Alert.alert("Success", "Shopping item deleted successfully.");
            } catch (err) {
              console.error("Failed to delete shopping item:", err);
              Alert.alert("Error", "Unable to delete shopping item.");
            }
          },
        },
      ],
    );
  };

  const handleTogglePurchased = async (item: ShoppingListItem) => {
    if (isTransferring || item.pantry_item_id !== null) {
      return;
    }

    if (Boolean(item.is_purchased)) {
      try {
        await updateShoppingItemPurchased(db, item.id, false);
        await loadItems();
      } catch (err) {
        console.error("Failed to update purchased status:", err);
        Alert.alert("Error", "Unable to update shopping item status.");
      }

      return;
    }

    setPendingPurchaseItemId(item.id);

    const defaultExpiry = new Date();
    defaultExpiry.setDate(defaultExpiry.getDate() + 7);

    setExpiryDate(defaultExpiry);
    setShowExpiryPicker(true);
  };

  const handleExpiryDateChange = async (
    event: { type: string },
    selectedDate?: Date,
  ) => {
    if (event.type !== "set" || !selectedDate) {
      setShowExpiryPicker(false);
      setPendingPurchaseItemId(null);
      return;
    }

    setShowExpiryPicker(false);

    if (pendingPurchaseItemId === null || isTransferring) {
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const selectedExpiry = new Date(selectedDate);
    selectedExpiry.setHours(0, 0, 0, 0);

    if (selectedExpiry < today) {
      Alert.alert(
        "Invalid Expiry Date",
        "Expiry date cannot be before today's purchase date.",
      );
      setPendingPurchaseItemId(null);
      return;
    }

    try {
      setIsTransferring(true);
      setExpiryDate(selectedDate);

      const formattedExpiryDate = formatDateForDatabase(selectedDate);

      await movePurchasedShoppingItemToPantry(
        db,
        pendingPurchaseItemId,
        formattedExpiryDate,
      );

      setPendingPurchaseItemId(null);

      await loadItems();

      Alert.alert(
        "Success",
        "Item purchased and automatically added to My Pantry!",
      );
    } catch (err) {
      console.error("Failed to move item to pantry:", err);

      setPendingPurchaseItemId(null);

      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Unable to move item to pantry.",
      );
    } finally {
      setIsTransferring(false);
    }
  };

  const renderItem = ({ item }: { item: ShoppingListItem }) => {
    const isPurchased = Boolean(item.is_purchased);
    const isAddedToPantry = item.pantry_item_id !== null;

    return (
      <View style={[styles.itemCard, { backgroundColor: colors.surface }]}>
        <View style={styles.itemInfo}>
          <Text style={[styles.itemName, { color: colors.text }]}>
            {item.name}
          </Text>

          <Text style={[styles.itemDetails, { color: colors.muted }]}>
            {formatPackCount(item.quantity, item.unit)} · {item.category}
          </Text>

          <Text
            style={[
              styles.status,
              {
                color: isPurchased ? "#16A34A" : colors.muted,
              },
            ]}
          >
            {isAddedToPantry
              ? "Added to Pantry"
              : isPurchased
                ? "Purchased"
                : "Pending"}
          </Text>

          {isAddedToPantry ? (
            <View style={[styles.statusToggle, { backgroundColor: "#16A34A" }]}>
              <Text style={styles.statusToggleText}>Added to Pantry</Text>
            </View>
          ) : (
            <Pressable
              style={[
                styles.statusToggle,
                {
                  backgroundColor: isPurchased ? "#DC2626" : "#16A34A",
                  opacity: isTransferring ? 0.5 : 1,
                },
              ]}
              onPress={() => handleTogglePurchased(item)}
              disabled={isTransferring}
            >
              <Text style={styles.statusToggleText}>
                {isPurchased ? "Mark Pending" : "Mark Purchased"}
              </Text>
            </Pressable>
          )}
        </View>

        {!isAddedToPantry && (
          <View style={styles.actions}>
            <Pressable
              style={[styles.actionButton, { backgroundColor: colors.primary }]}
              onPress={() => handleEditItem(item)}
            >
              <Text style={styles.actionText}>Edit</Text>
            </Pressable>

            <Pressable
              style={[styles.actionButton, { backgroundColor: "#DC2626" }]}
              onPress={() => handleDeleteItem(item)}
            >
              <Text style={styles.actionText}>Delete</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  const pendingItems = items.filter((item) => !Boolean(item.is_purchased));

  const purchasedItems = items.filter((item) => Boolean(item.is_purchased));

  const renderSection = (
    title: string,
    sectionItems: ShoppingListItem[],
    emptyMessage: string,
  ) => (
    <View style={styles.sectionContainer}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        {title} ({sectionItems.length})
      </Text>

      {sectionItems.length > 0 ? (
        sectionItems.map((item) => (
          <View key={item.id} style={styles.sectionItem}>
            {renderItem({ item })}
          </View>
        ))
      ) : (
        <Text style={[styles.message, { color: colors.muted }]}>
          {emptyMessage}
        </Text>
      )}
    </View>
  );

  return (
    <ScreenContainer scrollable={true}>
      <View style={styles.listHeader}>
        <SectionHeading
          title={listName}
          subtitle={`${items.length} shopping item(s)`}
        />

        <View style={[styles.formCard, { backgroundColor: colors.surface }]}>
          <Text style={[styles.formTitle, { color: colors.text }]}>
            {editingItemId !== null
              ? "Edit Shopping Item"
              : "Add Shopping Item"}
          </Text>

          <Text style={[styles.fieldLabel, { color: colors.text }]}>
            Grocery Name
          </Text>

          <TextInput
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="Enter grocery name"
            placeholderTextColor={colors.muted}
            value={name}
            onChangeText={setName}
          />

          <View style={styles.quantityContainer}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Quantity
            </Text>

            <QuantityStepper
              value={quantity}
              onChangeValue={setQuantity}
              onDecrement={() => adjustQuantity(-1)}
              onIncrement={() => adjustQuantity(1)}
              min={1}
              editable
              placeholder="Quantity"
            />
          </View>

          <View style={styles.unitContainer}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>
              Unit
            </Text>

            <View
              style={[styles.pickerContainer, { borderColor: colors.border }]}
            >
              <Picker
                selectedValue={unit}
                onValueChange={(value) => setUnit(value)}
                style={{ color: colors.text }}
                dropdownIconColor={colors.text}
              >
                {unitOptions.map((option) => (
                  <Picker.Item key={option} label={option} value={option} />
                ))}
              </Picker>
            </View>
          </View>

          <Text style={[styles.fieldLabel, { color: colors.text }]}>
            Category
          </Text>

          <View
            style={[styles.pickerContainer, { borderColor: colors.border }]}
          >
            <Picker
              selectedValue={category}
              onValueChange={(value) => setCategory(value)}
              style={{ color: colors.text }}
              dropdownIconColor={colors.text}
            >
              {categoryOptions.map((option) => (
                <Picker.Item key={option} label={option} value={option} />
              ))}
            </Picker>
          </View>

          <Pressable
            style={[
              styles.addButton,
              { backgroundColor: colors.primary },
              isSaving && styles.disabledButton,
            ]}
            onPress={handleAddOrUpdateItem}
            disabled={isSaving}
          >
            <Text style={styles.addButtonText}>
              {isSaving
                ? "Saving..."
                : editingItemId !== null
                  ? "Update Item"
                  : "Add Item"}
            </Text>
          </Pressable>

          {editingItemId !== null && (
            <Pressable
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={resetForm}
              disabled={isSaving}
            >
              <Text style={[styles.cancelText, { color: colors.text }]}>
                Cancel Editing
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={styles.loader}
        />
      ) : error ? (
        <Text style={[styles.message, { color: "#DC2626" }]}>{error}</Text>
      ) : (
        <>
          {renderSection(
            "Pending Items",
            pendingItems,
            "No pending items. Your shopping list is up to date!",
          )}

          {renderSection(
            "Purchased Items",
            purchasedItems,
            "No purchased items yet.",
          )}
        </>
      )}

      {showExpiryPicker && (
        <DateTimePicker
          value={expiryDate}
          mode="date"
          display="default"
          minimumDate={new Date()}
          onChange={handleExpiryDateChange}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listHeader: {
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  formCard: {
    padding: 16,
    borderRadius: 12,
    marginTop: 20,
    gap: 12,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  quantityContainer: {
    flex: 1,
  },
  unitContainer: {
    flex: 1,
  },
  pickerContainer: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
    justifyContent: "center",
  },
  addButton: {
    padding: 13,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 4,
  },
  disabledButton: {
    opacity: 0.6,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  cancelButton: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "600",
  },
  sectionContainer: {
    paddingHorizontal: 20,
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  sectionItem: {
    marginBottom: 12,
  },
  loader: {
    marginTop: 40,
  },
  message: {
    textAlign: "center",
    marginTop: 20,
    fontSize: 14,
  },
  itemCard: {
    padding: 16,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "700",
  },
  itemDetails: {
    fontSize: 13,
    marginTop: 5,
  },
  status: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 8,
  },
  statusToggle: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 7,
    marginTop: 10,
  },
  statusToggleText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 7,
  },
  actionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
});

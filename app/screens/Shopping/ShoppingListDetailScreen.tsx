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
import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";
import type { RootStackParamList } from "../../navigation/types";
import type { ShoppingListItem } from "../../models/shoppingList";

import {
  getShoppingListItems,
  addShoppingListItem,
  updateShoppingListItem,
  deleteShoppingListItem,
} from "../../repositories/shoppingRepository";

type Props = NativeStackScreenProps<RootStackParamList, "ShoppingListDetail">;

const unitOptions = ["pcs", "kg", "g", "L", "ml", "pack", "bottle"];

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
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [category, setCategory] = useState("Other");

  const [editingItemId, setEditingItemId] = useState<number | null>(null);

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
    setUnit("pcs");
    setCategory("Other");
    setEditingItemId(null);
  };

  const handleAddOrUpdateItem = async () => {
    const trimmedName = name.trim();
    const parsedQuantity = Number(quantity);

    if (!trimmedName) {
      Alert.alert("Validation", "Please enter a grocery name.");
      return;
    }

    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      Alert.alert("Validation", "Please enter a valid quantity.");
      return;
    }

    try {
      setIsSaving(true);

      const itemData = {
        list_id: listId,
        name: trimmedName,
        quantity: parsedQuantity,
        unit,
        category,
      };

      if (editingItemId !== null) {
        await updateShoppingListItem(db, editingItemId, itemData);
      } else {
        await addShoppingListItem(db, itemData);
      }

      resetForm();
      await loadItems();

      Alert.alert(
        "Success",
        editingItemId !== null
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

  const renderItem = ({ item }: { item: ShoppingListItem }) => {
    return (
      <View style={[styles.itemCard, { backgroundColor: colors.surface }]}>
        <View style={styles.itemInfo}>
          <Text style={[styles.itemName, { color: colors.text }]}>
            {item.name}
          </Text>

          <Text style={[styles.itemDetails, { color: colors.muted }]}>
            {item.quantity} {item.unit} · {item.category}
          </Text>

          <Text
            style={[
              styles.status,
              {
                color: item.is_purchased ? "#16A34A" : colors.muted,
              },
            ]}
          >
            {item.is_purchased ? "Purchased" : "Pending"}
          </Text>
        </View>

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
      </View>
    );
  };

  return (
    <ScreenContainer scrollable={false}>
      <FlatList
        style={styles.list}
        data={isLoading || error ? [] : items}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <SectionHeading
              title={listName}
              subtitle={`${items.length} shopping item(s)`}
            />

            <View
              style={[styles.formCard, { backgroundColor: colors.surface }]}
            >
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

              <View style={styles.row}>
                <View style={styles.quantityContainer}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Quantity
                  </Text>

                  <TextInput
                    style={[
                      styles.input,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                      },
                    ]}
                    placeholder="Quantity"
                    placeholderTextColor={colors.muted}
                    value={quantity}
                    onChangeText={setQuantity}
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={styles.unitContainer}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Unit
                  </Text>

                  <View
                    style={[
                      styles.pickerContainer,
                      { borderColor: colors.border },
                    ]}
                  >
                    <Picker
                      selectedValue={unit}
                      onValueChange={(value) => setUnit(value)}
                      style={{ color: colors.text }}
                      dropdownIconColor={colors.text}
                    >
                      {unitOptions.map((option) => (
                        <Picker.Item
                          key={option}
                          label={option}
                          value={option}
                        />
                      ))}
                    </Picker>
                  </View>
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

            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Shopping Items
            </Text>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator
              size="large"
              color={colors.primary}
              style={styles.loader}
            />
          ) : error ? (
            <Text style={[styles.message, { color: "#DC2626" }]}>{error}</Text>
          ) : (
            <Text style={[styles.message, { color: colors.muted }]}>
              No items added yet. Add your first grocery above.
            </Text>
          )
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginTop: 24,
    marginBottom: 8,
  },
  loader: {
    marginTop: 30,
  },
  message: {
    textAlign: "center",
    marginTop: 30,
    fontSize: 14,
  },
  list: {
    flex: 1,
  },
  listHeader: {
    paddingTop: 20,
    paddingBottom: 0,
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  itemSeparator: {
    height: 12,
  },
  itemCard: {
    padding: 16,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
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

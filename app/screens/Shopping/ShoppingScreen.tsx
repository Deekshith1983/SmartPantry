import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSQLiteContext } from "expo-sqlite";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";
import { useTheme } from "../../context/ThemeContext";

import type { ShoppingList } from "../../models/shoppingList";
import {
  getShoppingLists,
  addShoppingList,
  updateShoppingList,
  deleteShoppingList,
} from "../../repositories/shoppingRepository";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { TabParamList } from "../../navigation/types";

export default function ShoppingScreen() {
  const { colors } = useTheme();
  const db = useSQLiteContext();
  const navigation =
    useNavigation<BottomTabNavigationProp<TabParamList, "Shopping">>();

  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [listName, setListName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const loadShoppingLists = useCallback(async () => {
    try {
      setError("");
      const result = await getShoppingLists(db);
      setLists(result);
    } catch (err) {
      console.error("Failed to load shopping lists:", err);
      setError("Unable to load shopping lists. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const load = async () => {
        try {
          setError("");
          const result = await getShoppingLists(db);

          if (isActive) {
            setLists(result);
          }
        } catch (err) {
          console.error("Failed to load shopping lists:", err);

          if (isActive) {
            setError("Unable to load shopping lists. Please try again.");
          }
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      };

      load();

      return () => {
        isActive = false;
      };
    }, [db]),
  );

  const handleCreateList = async () => {
    const trimmedName = listName.trim();

    if (!trimmedName) {
      Alert.alert("List name required", "Please enter a shopping list name.");
      return;
    }

    try {
      setIsSaving(true);

      await addShoppingList(db, { name: trimmedName });

      setListName("");
      await loadShoppingLists();

      Alert.alert("Success", "Shopping list created successfully.");
    } catch (err) {
      console.error("Failed to create shopping list:", err);
      Alert.alert("Error", "Unable to create shopping list.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEditing = (list: ShoppingList) => {
    setEditingId(list.id);
    setEditingName(list.name);
  };

  const handleSaveEdit = async () => {
    const trimmedName = editingName.trim();

    if (!trimmedName) {
      Alert.alert("Name required", "Please enter a list name.");
      return;
    }

    if (editingId === null) return;

    try {
      await updateShoppingList(db, editingId, trimmedName);

      setEditingId(null);
      setEditingName("");

      await loadShoppingLists();
    } catch (err) {
      console.error("Failed to rename shopping list:", err);
      Alert.alert("Error", "Unable to rename shopping list.");
    }
  };

  const handleDeleteList = (list: ShoppingList) => {
    Alert.alert(
      "Delete Shopping List",
      `Are you sure you want to delete "${list.name}" and all its items?`,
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
              await deleteShoppingList(db, list.id);

              if (editingId === list.id) {
                setEditingId(null);
                setEditingName("");
              }

              await loadShoppingLists();
            } catch (err) {
              console.error("Failed to delete shopping list:", err);
              Alert.alert("Error", "Unable to delete shopping list.");
            }
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer>
      <SectionHeading
        title="Shopping Lists"
        subtitle="Plan your next grocery purchase"
      />

      <View style={styles.createSection}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Create New List
        </Text>

        <TextInput
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.surface,
            },
          ]}
          placeholder="Enter shopping list name"
          placeholderTextColor={colors.muted}
          value={listName}
          onChangeText={setListName}
          maxLength={60}
        />

        <AppButton
          title={isSaving ? "Creating..." : "+ Create Shopping List"}
          onPress={handleCreateList}
        />
      </View>

      <View style={styles.listSection}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          My Shopping Lists ({lists.length})
        </Text>

        {isLoading ? (
          <ActivityIndicator
            size="large"
            color={colors.primary}
            style={styles.loader}
          />
        ) : error ? (
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {error}
            </Text>

            <AppButton title="Try Again" onPress={loadShoppingLists} />
          </View>
        ) : lists.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🛒</Text>

            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No shopping lists created yet.
            </Text>

            <Text style={[styles.emptySubtext, { color: colors.muted }]}>
              Create your first shopping list above!
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContainer}
          >
            {lists.map((list) => (
              <View
                key={list.id}
                style={[styles.listCard, { backgroundColor: colors.surface }]}
              >
                {editingId === list.id ? (
                  <View style={styles.editContainer}>
                    <TextInput
                      style={[
                        styles.input,
                        styles.editInput,
                        {
                          color: colors.text,
                          backgroundColor: colors.surface,
                        },
                      ]}
                      value={editingName}
                      onChangeText={setEditingName}
                      placeholder="Enter new list name"
                      placeholderTextColor={colors.muted}
                      maxLength={60}
                      autoFocus
                    />

                    <View style={styles.actionRow}>
                      <Pressable
                        style={[
                          styles.actionButton,
                          { backgroundColor: colors.primary },
                        ]}
                        onPress={handleSaveEdit}
                      >
                        <Text style={styles.primaryActionText}>Save</Text>
                      </Pressable>

                      <Pressable
                        style={[styles.actionButton, styles.cancelButton]}
                        onPress={() => {
                          setEditingId(null);
                          setEditingName("");
                        }}
                      >
                        <Text style={styles.cancelText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    <Pressable
                      style={styles.listInfo}
                      onPress={() => {
                        navigation
                          .getParent()
                          ?.getParent()
                          ?.navigate("ShoppingListDetail", {
                            listId: list.id,
                            listName: list.name,
                          });
                      }}
                    >
                      <Text style={styles.listIcon}>🛍️</Text>

                      <View style={styles.listDetails}>
                        <Text style={[styles.listName, { color: colors.text }]}>
                          {list.name}
                        </Text>

                        <Text
                          style={[styles.listDate, { color: colors.muted }]}
                        >
                          Created:{" "}
                          {new Date(list.created_at).toLocaleDateString(
                            "en-IN",
                          )}
                        </Text>
                      </View>

                      <Text
                        style={{ color: colors.primary, fontWeight: "600" }}
                      >
                        View →
                      </Text>
                    </Pressable>

                    <View style={styles.actionRow}>
                      <Pressable
                        style={[
                          styles.actionButton,
                          { backgroundColor: colors.primary },
                        ]}
                        onPress={() => handleStartEditing(list)}
                      >
                        <Text style={styles.primaryActionText}>Rename</Text>
                      </Pressable>

                      <Pressable
                        style={[styles.actionButton, styles.deleteButton]}
                        onPress={() => handleDeleteList(list)}
                      >
                        <Text style={styles.deleteText}>Delete</Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  createSection: {
    marginTop: 24,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 4,
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    borderWidth: 1,
    borderColor: "#CCCCCC",
  },
  listSection: {
    marginTop: 32,
    flex: 1,
  },
  loader: {
    marginTop: 40,
  },
  emptyContainer: {
    alignItems: "center",
    marginTop: 40,
    gap: 10,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyText: {
    textAlign: "center",
    fontSize: 15,
  },
  emptySubtext: {
    textAlign: "center",
    fontSize: 13,
  },
  listContainer: {
    gap: 14,
    paddingBottom: 24,
  },
  listCard: {
    padding: 16,
    borderRadius: 16,
    gap: 16,
  },
  listInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  listIcon: {
    fontSize: 30,
  },
  listDetails: {
    flex: 1,
    gap: 5,
  },
  listName: {
    fontSize: 16,
    fontWeight: "700",
  },
  listDate: {
    fontSize: 12,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  deleteButton: {
    backgroundColor: "#FCE8E8",
  },
  deleteText: {
    color: "#C62828",
    fontWeight: "600",
  },
  editContainer: {
    gap: 12,
  },
  editInput: {
    width: "100%",
  },
  cancelButton: {
    backgroundColor: "#E5E5E5",
  },
  cancelText: {
    color: "#333333",
    fontWeight: "600",
  },
});

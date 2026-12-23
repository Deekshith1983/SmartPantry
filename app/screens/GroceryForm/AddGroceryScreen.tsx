import React, { useEffect, useLayoutEffect, useReducer, useState } from "react";

import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import DateTimePicker from "@react-native-community/datetimepicker";

import { useSQLiteContext } from "expo-sqlite";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import * as ImagePicker from "expo-image-picker";

import { useTheme } from "../../context/ThemeContext";

import type { RootStackParamList } from "../../navigation/types";

import {
  addPantryItem,
  getPantryItemById,
  updatePantryItem,
} from "../../repositories/pantryRepository";

import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";

import { saveGroceryPhoto, deleteGroceryPhoto } from "../../utils/imageStorage";

import ProductSearch from "../../components/common/grocery/ProductSearch";

import type { GroceryProduct } from "../../services/openFoodFactsServices";

import { getAppPreferences } from "../../services/preferenceService";

import { scheduleExpiryNotifications } from "../../services/notificationService";

type Props = NativeStackScreenProps<RootStackParamList, "AddGrocery">;

type FormValues = {
  name: string;
  quantity: string;
  unit: string;
  category: string;
  purchaseDate: Date;
  expiryDate: Date;
};

type FormAction =
  | {
      [K in keyof FormValues]: {
        type: "SET_FIELD";
        field: K;
        value: FormValues[K];
      };
    }[keyof FormValues]
  | {
      type: "LOAD";
      payload: FormValues;
    };

type FormErrors = Partial<Record<keyof FormValues, string>>;

type DatePickerType = "purchase" | "expiry" | null;

type ProductFieldLocks = {
  name: boolean;
  quantity: boolean;
  unit: boolean;
  category: boolean;
};

const categories = [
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

const units = ["pcs", "kg", "g", "L", "ml", "pack", "bottle"];

function createInitialForm(): FormValues {
  const today = new Date();

  const expiry = new Date(today);
  expiry.setDate(expiry.getDate() + 7);

  return {
    name: "",
    quantity: "1",
    unit: "pcs",
    category: "Other",
    purchaseDate: today,
    expiryDate: expiry,
  };
}

function formReducer(state: FormValues, action: FormAction): FormValues {
  if (action.type === "LOAD") {
    return action.payload;
  }

  return {
    ...state,
    [action.field]: action.value,
  };
}

export default function AddGroceryScreen({ navigation, route }: Props) {
  const db = useSQLiteContext();

  const { colors } = useTheme();

  const itemId = route.params?.itemId;

  const [form, dispatch] = useReducer(
    formReducer,
    undefined,
    createInitialForm,
  );

  const [errors, setErrors] = useState<FormErrors>({});

  const [productFieldLocks, setProductFieldLocks] = useState<ProductFieldLocks>(
    {
      name: false,
      quantity: false,
      unit: false,
      category: false,
    },
  );

  const [activeDatePicker, setActiveDatePicker] =
    useState<DatePickerType>(null);

  const [isSaving, setIsSaving] = useState(false);

  const [isLoadingExisting, setIsLoadingExisting] = useState(false);

  const [loadError, setLoadError] = useState("");

  const isEditing = itemId !== undefined;

  const [selectedPhotoUri, setSelectedPhotoUri] = useState<string | null>(null);

  const [originalPhotoUri, setOriginalPhotoUri] = useState<string | null>(null);

  const [selectedPhotoName, setSelectedPhotoName] = useState<string | null>(
    null,
  );

  const [selectedPhotoMimeType, setSelectedPhotoMimeType] = useState<
    string | null
  >(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: isEditing ? "Edit Grocery" : "Add Grocery",
    });
  }, [navigation, isEditing]);

  useEffect(() => {
    if (itemId === undefined) {
      return;
    }

    let isActive = true;

    async function loadItem() {
      try {
        setIsLoadingExisting(true);
        setLoadError("");

        const currentItemId = itemId;

        if (currentItemId === undefined) {
          return;
        }

        const item = await getPantryItemById(db, currentItemId);

        if (!item) {
          throw new Error("Grocery item was not found.");
        }

        if (!isActive) {
          return;
        }

        dispatch({
          type: "LOAD",
          payload: {
            name: item.name,
            quantity: String(item.quantity),
            unit: item.unit,
            category: item.category,
            purchaseDate: parseDatabaseDate(item.purchase_date),
            expiryDate: parseDatabaseDate(item.expiry_date),
          },
        });

        setSelectedPhotoUri(item.photo_uri);
        setOriginalPhotoUri(item.photo_uri);
      } catch (error) {
        if (isActive) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load grocery.",
          );
        }
      } finally {
        if (isActive) {
          setIsLoadingExisting(false);
        }
      }
    }

    loadItem();

    return () => {
      isActive = false;
    };
  }, [db, itemId]);

  function updateField<K extends keyof FormValues>(
    field: K,
    value: FormValues[K],
  ) {
    dispatch({
      type: "SET_FIELD",
      field,
      value,
    } as FormAction);

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
  }

  /**
   * Fills the grocery form using the selected MyFoodData result.
   *
   * Quantity and unit are separate form fields.
   * Dates and photo selection are deliberately untouched.
   */
  function handleProductSelect(product: GroceryProduct) {
    updateField("name", product.name);

    if (product.quantityProvided && product.quantity) {
      updateField("quantity", product.quantity);
    }

    if (product.unitProvided && units.includes(product.unit)) {
      updateField("unit", product.unit);
    }

    if (categories.includes(product.category)) {
      updateField("category", product.category);
    }

    setProductFieldLocks({
      name: true,
      quantity: product.quantityProvided && Boolean(product.quantity),
      unit: product.unitProvided && units.includes(product.unit),
      category: product.categoryLocked,
    });

    Alert.alert(
      "Product Selected",
      `${product.name} has been selected. Matched product details are locked; fields without a match can be entered manually.`,
    );
  }

  function validateForm(): boolean {
    const newErrors: FormErrors = {};

    if (!form.name.trim()) {
      newErrors.name = "Grocery name is required.";
    }

    const quantity = Number(form.quantity);

    if (
      form.quantity.trim() === "" ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      newErrors.quantity = "Enter a quantity greater than zero.";
    }

    if (!form.unit) {
      newErrors.unit = "Please select a unit.";
    }

    if (!form.category) {
      newErrors.category = "Please select a category.";
    }

    const purchaseDate = formatDateForDatabase(form.purchaseDate);

    const expiryDate = formatDateForDatabase(form.expiryDate);

    const today = formatDateForDatabase(new Date());

    if (purchaseDate > today) {
      newErrors.purchaseDate = "Purchase date cannot be in the future.";
    }

    if (expiryDate < purchaseDate) {
      newErrors.expiryDate = "Expiry date cannot be before purchase date.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  }

  async function handleSave() {
    if (!validateForm()) {
      return;
    }

    let newlySavedPhotoUri: string | null = null;
    let notificationWarning: string | null = null;

    try {
      setIsSaving(true);

      let finalPhotoUri = originalPhotoUri;

      if (!selectedPhotoUri) {
        finalPhotoUri = null;
      } else if (selectedPhotoUri !== originalPhotoUri) {
        newlySavedPhotoUri = await saveGroceryPhoto(
          selectedPhotoUri,
          selectedPhotoName,
          selectedPhotoMimeType,
        );

        finalPhotoUri = newlySavedPhotoUri;
      }

      const groceryData = {
        name: form.name.trim(),
        quantity: Number(form.quantity),
        unit: form.unit,
        category: form.category,
        purchase_date: formatDateForDatabase(form.purchaseDate),
        expiry_date: formatDateForDatabase(form.expiryDate),
        photo_uri: finalPhotoUri,
      };

      if (itemId !== undefined) {
        await updatePantryItem(db, itemId, groceryData);
      } else {
        await addPantryItem(db, groceryData);
      }

      try {
        const preferences = await getAppPreferences();

        await scheduleExpiryNotifications(
          db,
          preferences.expiryRemindersEnabled,
          preferences.expiryReminderDays,
        );
      } catch (error) {
        console.error(
          "Grocery saved, but expiry reminders could not refresh:",
          error,
        );

        notificationWarning =
          error instanceof Error
            ? error.message
            : "Expiry reminders could not be refreshed.";
      }

      if (originalPhotoUri && originalPhotoUri !== finalPhotoUri) {
        deleteGroceryPhoto(originalPhotoUri);
      }

      navigation.goBack();

      Alert.alert(
        notificationWarning
          ? "Grocery saved, reminders unavailable"
          : "Success",
        notificationWarning
          ? `The grocery was saved, but expiry reminders could not be updated. ${notificationWarning}`
          : isEditing
            ? "Grocery updated successfully."
            : "Grocery added successfully.",
      );
    } catch (error) {
      if (newlySavedPhotoUri) {
        deleteGroceryPhoto(newlySavedPhotoUri);
      }

      Alert.alert(
        "Error",
        error instanceof Error
          ? error.message
          : "Something went wrong while saving.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleDateChange(selectedDate: Date) {
    if (!activeDatePicker) {
      return;
    }

    if (activeDatePicker === "purchase") {
      const selectedPurchaseDate = formatDateForDatabase(selectedDate);

      const currentExpiryDate = formatDateForDatabase(form.expiryDate);

      const nextExpiryDate =
        selectedPurchaseDate > currentExpiryDate
          ? selectedDate
          : form.expiryDate;

      dispatch({
        type: "LOAD",
        payload: {
          ...form,
          purchaseDate: selectedDate,
          expiryDate: nextExpiryDate,
        },
      });

      setErrors((previous) => ({
        ...previous,
        purchaseDate: undefined,
        expiryDate: undefined,
      }));
    } else {
      dispatch({
        type: "LOAD",
        payload: {
          ...form,
          expiryDate: selectedDate,
        },
      });

      setErrors((previous) => ({
        ...previous,
        expiryDate: undefined,
      }));
    }
  }

  function renderError(message?: string) {
    if (!message) {
      return null;
    }

    return <Text style={styles.errorText}>{message}</Text>;
  }

  const styles = createStyles(colors);

  async function takeGroceryPhoto() {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Camera permission required",
          "Please allow camera access to photograph your groceries.",
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        const asset = result.assets[0];

        setSelectedPhotoUri(asset.uri);
        setSelectedPhotoName(asset.fileName ?? null);
        setSelectedPhotoMimeType(asset.mimeType ?? null);
      }
    } catch {
      Alert.alert("Camera error", "Unable to capture the grocery photo.");
    }
  }

  async function chooseGroceryPhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        const asset = result.assets[0];

        setSelectedPhotoUri(asset.uri);
        setSelectedPhotoName(asset.fileName ?? null);
        setSelectedPhotoMimeType(asset.mimeType ?? null);
      }
    } catch {
      Alert.alert("Gallery error", "Unable to select the grocery photo.");
    }
  }

  function removeSelectedPhoto() {
    setSelectedPhotoUri(null);
    setSelectedPhotoName(null);
    setSelectedPhotoMimeType(null);
  }

  if (isLoadingExisting) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { justifyContent: "center" }]}
        edges={["bottom"]}
      >
        <Text style={styles.loadingText}>Loading grocery...</Text>
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{loadError}</Text>

          <Pressable style={styles.button} onPress={() => navigation.goBack()}>
            <Text style={styles.buttonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.heading}>
            {isEditing ? "Update grocery details" : "Enter grocery details"}
          </Text>

          <Text style={styles.description}>
            Keep track of what you buy and when it expires.
          </Text>

          <View style={styles.productSearchSection}>
            {!isEditing && <ProductSearch onSelect={handleProductSelect} />}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Grocery name *</Text>

            <TextInput
              style={[
                styles.input,
                productFieldLocks.name && styles.disabledInput,
              ]}
              placeholder="e.g. Milk, Apples, Rice"
              placeholderTextColor={colors.muted}
              value={form.name}
              onChangeText={(value) => updateField("name", value)}
              editable={!productFieldLocks.name}
              accessibilityState={{ disabled: productFieldLocks.name }}
              autoCapitalize="words"
              returnKeyType="next"
              maxLength={80}
            />

            {renderError(errors.name)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Quantity *</Text>

            <View style={styles.quantityRow}>
              <TextInput
                style={[
                  styles.input,
                  styles.quantityInput,
                  productFieldLocks.quantity && styles.disabledInput,
                ]}
                placeholder="e.g. 2"
                placeholderTextColor={colors.muted}
                value={form.quantity}
                onChangeText={(value) => updateField("quantity", value)}
                editable={!productFieldLocks.quantity}
                accessibilityState={{
                  disabled: productFieldLocks.quantity,
                }}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />

              <View style={styles.unitContainer}>
                {units.map((unit) => {
                  const selected = form.unit === unit;

                  return (
                    <Pressable
                      key={unit}
                      onPress={() => updateField("unit", unit)}
                      style={[
                        styles.chip,
                        selected && styles.selectedChip,
                        productFieldLocks.unit && styles.disabledChip,
                      ]}
                      disabled={productFieldLocks.unit}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected,
                        disabled: productFieldLocks.unit,
                      }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.selectedChipText,
                        ]}
                      >
                        {unit}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {renderError(errors.quantity)}
            {renderError(errors.unit)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Category *</Text>

            <View style={styles.chipContainer}>
              {categories.map((category) => {
                const selected = form.category === category;

                return (
                  <Pressable
                    key={category}
                    onPress={() => updateField("category", category)}
                    style={[
                      styles.chip,
                      selected && styles.selectedChip,
                      productFieldLocks.category && styles.disabledChip,
                    ]}
                    disabled={productFieldLocks.category}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected,
                      disabled: productFieldLocks.category,
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.selectedChipText,
                      ]}
                    >
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {renderError(errors.category)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Purchase date *</Text>

            <Pressable
              style={styles.dateButton}
              onPress={() =>
                setActiveDatePicker(
                  activeDatePicker === "purchase" ? null : "purchase",
                )
              }
            >
              <Text style={styles.dateText}>
                {formatDateForDisplay(form.purchaseDate)}
              </Text>

              <Text style={styles.dateIcon}>📅</Text>
            </Pressable>

            {renderError(errors.purchaseDate)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Expiry date *</Text>

            <Pressable
              style={styles.dateButton}
              onPress={() =>
                setActiveDatePicker(
                  activeDatePicker === "expiry" ? null : "expiry",
                )
              }
            >
              <Text style={styles.dateText}>
                {formatDateForDisplay(form.expiryDate)}
              </Text>

              <Text style={styles.dateIcon}>📅</Text>
            </Pressable>

            {renderError(errors.expiryDate)}
          </View>

          {activeDatePicker && (
            <View style={styles.datePickerContainer}>
              <Text style={styles.label}>
                Select {activeDatePicker === "purchase" ? "purchase" : "expiry"}{" "}
                date
              </Text>

              <DateTimePicker
                value={
                  activeDatePicker === "purchase"
                    ? form.purchaseDate
                    : form.expiryDate
                }
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                maximumDate={
                  activeDatePicker === "purchase" ? new Date() : undefined
                }
                minimumDate={
                  activeDatePicker === "expiry" ? form.purchaseDate : undefined
                }
                onValueChange={(_event, selectedDate) => {
                  handleDateChange(selectedDate);

                  if (Platform.OS === "android") {
                    setActiveDatePicker(null);
                  }
                }}
                onDismiss={() => {
                  setActiveDatePicker(null);
                }}
              />

              {Platform.OS === "ios" && (
                <Pressable
                  style={styles.doneButton}
                  onPress={() => setActiveDatePicker(null)}
                >
                  <Text style={styles.doneButtonText}>Done</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Grocery photo</Text>

            {selectedPhotoUri ? (
              <View style={styles.photoPreviewContainer}>
                <Image
                  source={{ uri: selectedPhotoUri }}
                  style={styles.photoPreview}
                  resizeMode="cover"
                />

                <Pressable
                  style={styles.removePhotoButton}
                  onPress={removeSelectedPhoto}
                >
                  <Text style={styles.removePhotoText}>Remove Photo</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoEmpty}>
                <Text style={styles.photoDescription}>
                  No grocery photo selected.
                </Text>
              </View>
            )}

            <View style={styles.photoActions}>
              <Pressable
                style={styles.photoActionButton}
                onPress={takeGroceryPhoto}
              >
                <Text style={styles.photoActionText}>Take Photo</Text>
              </Pressable>

              <Pressable
                style={styles.photoActionButton}
                onPress={chooseGroceryPhoto}
              >
                <Text style={styles.photoActionText}>Choose from Gallery</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            style={[
              styles.button,
              (isSaving || isLoadingExisting) && styles.disabledButton,
            ]}
            onPress={handleSave}
            disabled={isSaving || isLoadingExisting}
          >
            <Text style={styles.buttonText}>
              {isSaving
                ? "Saving..."
                : isEditing
                  ? "Update Grocery"
                  : "Save Grocery"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },

    keyboardContainer: {
      flex: 1,
    },

    content: {
      padding: 20,
      paddingBottom: 40,
      gap: 20,
    },

    heading: {
      fontSize: 23,
      fontWeight: "700",
      color: colors.text,
    },

    description: {
      fontSize: 14,
      color: colors.muted,
      marginTop: -14,
    },

    field: {
      gap: 9,
    },

    label: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },

    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.surface,
    },

    disabledInput: {
      backgroundColor: colors.background,
      color: colors.muted,
      opacity: 0.8,
    },

    quantityRow: {
      gap: 12,
    },

    quantityInput: {
      width: "100%",
    },

    unitContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },

    chipContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
    },

    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      paddingHorizontal: 13,
      paddingVertical: 9,
      backgroundColor: colors.surface,
    },

    selectedChip: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },

    disabledChip: {
      opacity: 0.6,
    },

    lockedFieldHint: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
    },

    chipText: {
      fontSize: 13,
      color: colors.text,
    },

    selectedChipText: {
      color: "#FFFFFF",
      fontWeight: "600",
    },

    dateButton: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 14,
      backgroundColor: colors.surface,
    },

    dateText: {
      fontSize: 15,
      color: colors.text,
    },

    dateIcon: {
      fontSize: 18,
    },

    datePickerContainer: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      backgroundColor: colors.surface,
      gap: 8,
    },

    doneButton: {
      alignSelf: "flex-end",
      padding: 10,
    },

    doneButtonText: {
      color: colors.primary,
      fontWeight: "700",
      fontSize: 15,
    },

    photoDescription: {
      fontSize: 13,
      color: colors.muted,
    },

    button: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 16,
      alignItems: "center",
      marginTop: 5,
    },

    buttonText: {
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "700",
    },

    disabledButton: {
      opacity: 0.6,
    },

    errorText: {
      color: "#DC2626",
      fontSize: 13,
    },

    photoPreviewContainer: {
      gap: 10,
    },

    photoPreview: {
      width: "100%",
      height: 210,
      borderRadius: 12,
      backgroundColor: colors.border,
    },

    photoEmpty: {
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: "dashed",
      borderRadius: 12,
      alignItems: "center",
    },

    photoActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },

    photoActionButton: {
      flex: 1,
      minWidth: 130,
      padding: 13,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: "center",
    },

    photoActionText: {
      color: colors.primary,
      fontWeight: "600",
    },

    removePhotoButton: {
      alignSelf: "flex-start",
      padding: 9,
    },

    removePhotoText: {
      color: "#DC2626",
      fontWeight: "600",
    },

    loadingText: {
      textAlign: "center",
      color: colors.text,
      fontSize: 16,
    },

    errorContainer: {
      flex: 1,
      justifyContent: "center",
      padding: 20,
      gap: 20,
    },

    productSearchSection: {
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
  });
}

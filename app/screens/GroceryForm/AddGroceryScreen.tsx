import React, { useEffect, useLayoutEffect, useReducer, useState } from "react";

import {
  ActivityIndicator,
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
  findMatchingActiveBatch,
  getPantryItemById,
  updatePantryItem,
} from "../../repositories/pantryRepository";

import type { PantryItem } from "../../models/pantryItem";

import {
  formatDateForDatabase,
  formatDateForDisplay,
  parseDatabaseDate,
} from "../../utils/dateUtils";

import {
  NET_WEIGHT_UNITS,
  PACKAGE_UNITS,
  formatNetWeight,
  formatPackCount,
  normalizeBatchCode,
  normalizeNetWeightUnit,
  normalizePackageUnit,
  parsePackageQuantity,
  roundQuantity,
} from "../../utils/inventoryUtils";

import { saveGroceryPhoto, deleteGroceryPhoto } from "../../utils/imageStorage";

import ProductSearch from "../../components/common/grocery/ProductSearch";

import QuantityStepper from "../../components/common/QuantityStepper";

import type { GroceryProduct } from "../../services/openFoodFactsServices";

import { getAppPreferences } from "../../services/preferenceService";

import { scheduleExpiryNotifications } from "../../services/notificationService";

type Props = NativeStackScreenProps<RootStackParamList, "AddGrocery">;

type FormValues = {
  name: string;
  /** Whole number of packages/units (e.g. "2"). */
  quantity: string;
  /** Package type (e.g. "pack", "bottle", "pcs", "box", "bag"). */
  unit: string;
  /** Optional net weight/volume of ONE package (e.g. "35"). */
  netWeight: string;
  /** Measurement unit for netWeight (e.g. "g", "kg", "ml", "L"). */
  netWeightUnit: string;
  category: string;
  batchCode: string;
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
  netWeight: boolean;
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

const units: string[] = [...PACKAGE_UNITS];
const netWeightUnits: string[] = [...NET_WEIGHT_UNITS];

function createInitialForm(): FormValues {
  const today = new Date();

  const expiry = new Date(today);
  expiry.setDate(expiry.getDate() + 7);

  return {
    name: "",
    quantity: "1",
    unit: "pack",
    netWeight: "",
    netWeightUnit: "g",
    category: "Other",
    batchCode: "",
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
      netWeight: false,
      unit: false,
      category: false,
    },
  );

  const [matchingBatch, setMatchingBatch] = useState<PantryItem | null>(null);

  const [activeDatePicker, setActiveDatePicker] =
    useState<DatePickerType>(null);

  const [isSaving, setIsSaving] = useState(false);

  const [isSearchingProduct, setIsSearchingProduct] = useState(false);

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
            quantity: String(Math.max(1, Math.round(item.quantity))),
            unit: normalizePackageUnit(item.unit),
            netWeight:
              item.net_weight !== null && item.net_weight !== undefined
                ? String(item.net_weight)
                : "",
            netWeightUnit: normalizeNetWeightUnit(item.net_weight_unit) ?? "g",
            category: item.category,
            batchCode: item.batch_code ?? "",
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

  const parsedNetWeight =
    form.netWeight.trim() !== "" &&
    Number.isFinite(Number(form.netWeight)) &&
    Number(form.netWeight) > 0
      ? roundQuantity(Number(form.netWeight))
      : null;

  const parsedNetWeightUnit =
    parsedNetWeight !== null
      ? normalizeNetWeightUnit(form.netWeightUnit)
      : null;

  const formattedNetWeight = formatNetWeight(
    parsedNetWeight,
    parsedNetWeightUnit,
  );

  const parsedPackCount = parsePackageQuantity(form.quantity);

  useEffect(() => {
    if (isEditing) {
      setMatchingBatch(null);
      return;
    }

    const trimmedName = form.name.trim();
    if (!trimmedName || !form.category || !form.unit) {
      setMatchingBatch(null);
      return;
    }

    let isActive = true;
    const expiryDate = formatDateForDatabase(form.expiryDate);

    async function checkMatch() {
      try {
        const match = await findMatchingActiveBatch(db, {
          name: trimmedName,
          category: form.category,
          unit: form.unit,
          net_weight: parsedNetWeight,
          net_weight_unit: parsedNetWeightUnit,
          expiry_date: expiryDate,
          batch_code: form.batchCode,
        });

        if (isActive) {
          setMatchingBatch(match);
        }
      } catch {
        if (isActive) {
          setMatchingBatch(null);
        }
      }
    }

    void checkMatch();

    return () => {
      isActive = false;
    };
  }, [
    db,
    isEditing,
    form.name,
    form.category,
    form.unit,
    parsedNetWeight,
    parsedNetWeightUnit,
    form.expiryDate,
    form.batchCode,
  ]);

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

  function adjustQuantity(amount: number) {
    const current = Number(form.quantity);
    const base =
      Number.isFinite(current) && current >= 1 ? Math.floor(current) : 1;
    const nextQuantity = Math.max(1, base + amount);

    updateField("quantity", String(nextQuantity));
  }

  function clearSelectedProduct() {
    setProductFieldLocks({
      name: false,
      netWeight: false,
      unit: false,
      category: false,
    });
    updateField("netWeight", "");
    updateField("netWeightUnit", "g");
    updateField("quantity", "1");
  }

  /**
   * Fills the grocery form using the selected MyFoodData result.
   *
   * API measurements (e.g. "35 g") are stored strictly as net weight per pack.
   * Quantity always tracks whole packages and defaults to 1.
   */
  function handleProductSelect(product: GroceryProduct) {
    const hasNetWeight =
      product.netWeightProvided &&
      Boolean(product.netWeight) &&
      Number.isFinite(Number(product.netWeight)) &&
      Number(product.netWeight) > 0;
    const normalizedApiNetWeightUnit = normalizeNetWeightUnit(
      product.netWeightUnit,
    );
    const packageUnit = normalizePackageUnit(product.packageUnit);

    updateField("name", product.name);
    updateField("quantity", "1");
    updateField("unit", units.includes(packageUnit) ? packageUnit : "pack");

    if (hasNetWeight && normalizedApiNetWeightUnit) {
      updateField("netWeight", product.netWeight);
      updateField("netWeightUnit", normalizedApiNetWeightUnit);
    } else {
      updateField("netWeight", "");
      updateField("netWeightUnit", "g");
    }

    if (categories.includes(product.category)) {
      updateField("category", product.category);
    }

    setProductFieldLocks({
      name: true,
      netWeight: hasNetWeight && Boolean(normalizedApiNetWeightUnit),
      unit: true,
      category: product.categoryLocked,
    });

    Alert.alert(
      "Product Selected",
      hasNetWeight && normalizedApiNetWeightUnit
        ? `${product.name} (${product.netWeight} ${normalizedApiNetWeightUnit} per ${packageUnit}) selected. Use + and − to set the number of ${packageUnit}s.`
        : `${product.name} selected. Use + and − to set the number of ${packageUnit}s.`,
    );
  }

  function validateForm(): boolean {
    const newErrors: FormErrors = {};

    if (!form.name.trim()) {
      newErrors.name = "Grocery name is required.";
    }

    if (parsePackageQuantity(form.quantity) === null) {
      newErrors.quantity = "Enter a whole number of packages (minimum 1).";
    }

    if (form.netWeight.trim() !== "") {
      const weight = Number(form.netWeight);
      if (!Number.isFinite(weight) || weight <= 0) {
        newErrors.netWeight = "Net weight must be greater than zero.";
      }
    }

    if (!form.unit) {
      newErrors.unit = "Please select a package type.";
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
    let mergedIntoExistingBatch = false;
    let mergedTotalQuantity = 0;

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

      const packageCount = parsePackageQuantity(form.quantity) ?? 1;

      const groceryData = {
        name: form.name.trim(),
        quantity: packageCount,
        unit: form.unit,
        category: form.category,
        purchase_date: formatDateForDatabase(form.purchaseDate),
        expiry_date: formatDateForDatabase(form.expiryDate),
        batch_code: normalizeBatchCode(form.batchCode),
        net_weight: parsedNetWeight,
        net_weight_unit: parsedNetWeightUnit,
        photo_uri: finalPhotoUri,
      };

      if (itemId !== undefined) {
        await updatePantryItem(db, itemId, groceryData);
      } else {
        const result = await addPantryItem(db, groceryData);
        mergedIntoExistingBatch = result.merged;
        mergedTotalQuantity = result.totalQuantity;
        if (result.merged && !result.photoAttached && newlySavedPhotoUri) {
          deleteGroceryPhoto(newlySavedPhotoUri);
          newlySavedPhotoUri = null;
        }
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
            : mergedIntoExistingBatch
              ? `Matching pantry batch updated. Total available: ${formatPackCount(mergedTotalQuantity, form.unit)}.`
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
            {!isEditing && (
              <ProductSearch
                onSelect={handleProductSelect}
                onLoadingChange={setIsSearchingProduct}
              />
            )}
          </View>

          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Grocery name *</Text>
              {(productFieldLocks.name ||
                productFieldLocks.netWeight ||
                productFieldLocks.unit ||
                productFieldLocks.category) && (
                <Pressable onPress={clearSelectedProduct}>
                  <Text style={styles.clearLockText}>Clear product lock</Text>
                </Pressable>
              )}
            </View>

            <TextInput
              style={[
                styles.input,
                productFieldLocks.name && styles.disabledInput,
              ]}
              placeholder="e.g. Britannia White Bread, Milk, Eggs"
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
            <Text style={styles.label}>
              {form.unit === "pack"
                ? "Number of packs *"
                : `Quantity (${form.unit}) *`}
            </Text>

            <QuantityStepper
              value={form.quantity}
              onChangeValue={(value) => updateField("quantity", value)}
              onDecrement={() => adjustQuantity(-1)}
              onIncrement={() => adjustQuantity(1)}
              min={1}
              editable
              placeholder="1"
              decreaseLabel="Decrease number of packages"
              increaseLabel="Increase number of packages"
            />

            {renderError(errors.quantity)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Package type *</Text>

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

            {renderError(errors.unit)}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              Net weight per {form.unit === "pcs" ? "unit" : form.unit}{" "}
              (optional)
            </Text>

            {productFieldLocks.netWeight && formattedNetWeight ? (
              <View style={[styles.input, styles.disabledInput]}>
                <Text style={styles.lockedPackageText}>
                  {formattedNetWeight} per {form.unit}
                </Text>
              </View>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 35, 500"
                  placeholderTextColor={colors.muted}
                  value={form.netWeight}
                  onChangeText={(value) => updateField("netWeight", value)}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />

                <View style={styles.unitContainer}>
                  {netWeightUnits.map((weightUnit) => {
                    const selected = form.netWeightUnit === weightUnit;

                    return (
                      <Pressable
                        key={weightUnit}
                        onPress={() => updateField("netWeightUnit", weightUnit)}
                        style={[
                          styles.chip,
                          selected && styles.selectedChip,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selected && styles.selectedChipText,
                          ]}
                        >
                          {weightUnit}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <Text style={styles.lockedFieldHint}>
              Describes the weight inside one package. Changing the number of{" "}
              {form.unit === "pcs" ? "units" : `${form.unit}s`} does not alter
              this value.
            </Text>

            {renderError(errors.netWeight)}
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
            <Text style={styles.label}>Batch / lot code (optional)</Text>

            <TextInput
              style={styles.input}
              placeholder="e.g. LOT-204 (keeps separate batches distinct)"
              placeholderTextColor={colors.muted}
              value={form.batchCode}
              onChangeText={(value) => updateField("batchCode", value)}
              autoCapitalize="characters"
              returnKeyType="done"
              maxLength={40}
            />
          </View>

          {!isEditing && matchingBatch && parsedPackCount !== null && (
            <View style={styles.mergeNotice}>
              <Text style={styles.mergeNoticeTitle}>
                Will merge with existing pantry batch
              </Text>
              <Text style={styles.mergeNoticeText}>
                Existing:{" "}
                {formatPackCount(matchingBatch.quantity, matchingBatch.unit)}
                {formatNetWeight(
                  matchingBatch.net_weight,
                  matchingBatch.net_weight_unit,
                )
                  ? ` (${formatNetWeight(
                      matchingBatch.net_weight,
                      matchingBatch.net_weight_unit,
                    )} per ${matchingBatch.unit})`
                  : ""}{" "}
                · expires{" "}
                {formatDateForDisplay(
                  parseDatabaseDate(matchingBatch.expiry_date),
                )}
                {matchingBatch.batch_code
                  ? ` · Batch ${matchingBatch.batch_code}`
                  : ""}
                {" → "}New total:{" "}
                {formatPackCount(
                  Math.round(matchingBatch.quantity) + parsedPackCount,
                  matchingBatch.unit,
                )}
              </Text>
            </View>
          )}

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

      {isSearchingProduct && (
        <View
          style={styles.searchLoadingOverlay}
          pointerEvents="auto"
          accessibilityViewIsModal
          accessibilityLabel="Searching products"
        >
          <View style={styles.searchLoadingCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.searchLoadingText}>Searching products...</Text>
          </View>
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

    quantityControl: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    quantityStepButton: {
      width: 44,
      height: 48,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
    },

    quantityStepDisabled: {
      opacity: 0.45,
    },

    quantityStepText: {
      fontSize: 24,
      fontWeight: "600",
      color: colors.text,
      lineHeight: 28,
    },

    quantityInput: {
      flex: 1,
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

    labelRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },

    clearLockText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.primary,
    },

    lockedPackageText: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.muted,
    },

    mergeNotice: {
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.surface,
      gap: 4,
    },

    mergeNoticeTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.primary,
    },

    mergeNoticeText: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.text,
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

    searchLoadingOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 999,
      elevation: 999,
      backgroundColor: "rgba(0, 0, 0, 0.35)",
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },

    searchLoadingCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      elevation: 1000,
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
    },

    searchLoadingText: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
  });
}

import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useTheme } from "../../context/ThemeContext";
import type { PantryItem } from "../../models/pantryItem";
import { formatDateForDisplay, parseDatabaseDate } from "../../utils/dateUtils";
import {
  formatNetWeight,
  formatPackCount,
  parsePackageQuantity,
} from "../../utils/inventoryUtils";
import QuantityStepper from "./QuantityStepper";

export type QuantityActionMode = "consume" | "waste" | "remove";

type Props = {
  visible: boolean;
  mode: QuantityActionMode;
  batch: PantryItem | null;
  onClose: () => void;
  onConfirm: (quantity: number, removeEntireBatch?: boolean) => Promise<void> | void;
};

const MODE_COPY: Record<
  QuantityActionMode,
  {
    title: string;
    description: string;
    confirmLabel: string;
    accentColor: string;
  }
> = {
  consume: {
    title: "Consume Packages",
    description: "Select how many whole packages you consumed.",
    confirmLabel: "Consume",
    accentColor: "#16A34A",
  },
  waste: {
    title: "Record Wasted Packages",
    description: "Select how many whole packages were wasted or spoiled.",
    confirmLabel: "Record Waste",
    accentColor: "#DC2626",
  },
  remove: {
    title: "Remove Packages",
    description: "Remove a number of packages or delete the entire batch.",
    confirmLabel: "Remove",
    accentColor: "#DC2626",
  },
};

export default function QuantityActionModal({
  visible,
  mode,
  batch,
  onClose,
  onConfirm,
}: Props) {
  const { colors } = useTheme();
  const [quantityText, setQuantityText] = useState("1");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (visible && batch) {
      setQuantityText("1");
      setError("");
      setIsSubmitting(false);
    }
  }, [visible, batch, mode]);

  if (!batch) {
    return null;
  }

  const copy = MODE_COPY[mode];
  const maxQuantity = Math.max(1, Math.round(batch.quantity));
  const parsedQuantity = parsePackageQuantity(quantityText);
  const isValidQuantity =
    parsedQuantity !== null && parsedQuantity <= maxQuantity;
  const remainingQuantity = isValidQuantity
    ? maxQuantity - parsedQuantity
    : maxQuantity;
  const netWeightLabel = formatNetWeight(
    batch.net_weight,
    batch.net_weight_unit,
  );
  const halfQuantity = Math.floor(maxQuantity / 2);

  function adjust(delta: number) {
    const current = Number(quantityText);
    const base =
      Number.isFinite(current) && current >= 1 ? Math.floor(current) : 1;
    const next = Math.min(maxQuantity, Math.max(1, base + delta));
    setQuantityText(String(next));
    setError("");
  }

  function applyPreset(amount: number) {
    const next = Math.min(maxQuantity, Math.max(1, Math.floor(amount)));
    setQuantityText(String(next));
    setError("");
  }

  async function handleConfirmQuantity() {
    if (!isValidQuantity || parsedQuantity === null) {
      setError(`Enter a whole number between 1 and ${maxQuantity}.`);
      return;
    }

    try {
      setIsSubmitting(true);
      setError("");
      await onConfirm(parsedQuantity, false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update inventory.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemoveEntireBatch() {
    try {
      setIsSubmitting(true);
      setError("");
      await onConfirm(maxQuantity, true);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove batch.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>
            {copy.title}
          </Text>

          <Text style={[styles.subtitle, { color: colors.muted }]}>
            {batch.name} · {formatPackCount(maxQuantity, batch.unit)} available
            {"\n"}
            Expiry date:{" "}
            {formatDateForDisplay(parseDatabaseDate(batch.expiry_date))}
            {batch.batch_code ? ` · Batch ${batch.batch_code}` : ""}
            {netWeightLabel ? `\nNet weight: ${netWeightLabel} per ${batch.unit}` : ""}
          </Text>

          <Text style={[styles.description, { color: colors.muted }]}>
            {copy.description}
          </Text>

          <QuantityStepper
            value={quantityText}
            onChangeValue={(next) => {
              setQuantityText(next);
              setError("");
            }}
            onDecrement={() => adjust(-1)}
            onIncrement={() => adjust(1)}
            min={1}
            max={maxQuantity}
            editable
            disabled={isSubmitting}
          />

          <View style={styles.presets}>
            <Pressable
              style={[
                styles.presetChip,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
              onPress={() => applyPreset(1)}
              disabled={isSubmitting}
            >
              <Text style={[styles.presetText, { color: colors.text }]}>
                {formatPackCount(1, batch.unit)}
              </Text>
            </Pressable>

            {maxQuantity >= 3 && halfQuantity >= 1 && (
              <Pressable
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => applyPreset(halfQuantity)}
                disabled={isSubmitting}
              >
                <Text style={[styles.presetText, { color: colors.text }]}>
                  Half ({halfQuantity})
                </Text>
              </Pressable>
            )}

            {maxQuantity > 1 && (
              <Pressable
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => applyPreset(maxQuantity)}
                disabled={isSubmitting}
              >
                <Text style={[styles.presetText, { color: colors.text }]}>
                  All ({maxQuantity})
                </Text>
              </Pressable>
            )}
          </View>

          <View style={styles.summaryBox}>
            <Text style={[styles.remainingText, { color: colors.muted }]}>
              Remaining:{" "}
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {formatPackCount(remainingQuantity, batch.unit)}
              </Text>
            </Text>
            {netWeightLabel ? (
              <Text style={[styles.netWeightNote, { color: colors.muted }]}>
                Net weight per {batch.unit} remains {netWeightLabel}.
              </Text>
            ) : null}
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              style={[
                styles.primaryButton,
                { backgroundColor: copy.accentColor },
                isSubmitting && styles.disabled,
              ]}
              onPress={() => void handleConfirmQuantity()}
              disabled={isSubmitting}
            >
              <Text style={styles.primaryButtonText}>
                {isSubmitting
                  ? "Saving..."
                  : `${copy.confirmLabel} ${isValidQuantity && parsedQuantity !== null ? formatPackCount(parsedQuantity, batch.unit) : ""}`}
              </Text>
            </Pressable>

            {mode === "remove" && (
              <Pressable
                style={[
                  styles.outlineDangerButton,
                  isSubmitting && styles.disabled,
                ]}
                onPress={() => void handleRemoveEntireBatch()}
                disabled={isSubmitting}
              >
                <Text style={styles.outlineDangerText}>
                  Remove Entire Batch ({formatPackCount(maxQuantity, batch.unit)})
                </Text>
              </Pressable>
            )}

            <Pressable
              style={[
                styles.cancelButton,
                { borderColor: colors.border },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
            >
              <Text style={[styles.cancelText, { color: colors.text }]}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  description: {
    fontSize: 13,
  },
  presets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  presetText: {
    fontSize: 12,
    fontWeight: "600",
  },
  summaryBox: {
    gap: 3,
  },
  remainingText: {
    fontSize: 13,
  },
  netWeightNote: {
    fontSize: 12,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 13,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  primaryButton: {
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  outlineDangerButton: {
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DC2626",
    alignItems: "center",
  },
  outlineDangerText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
  cancelButton: {
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "600",
  },
  disabled: {
    opacity: 0.6,
  },
});

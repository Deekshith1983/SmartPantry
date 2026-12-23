import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useTheme } from "../../context/ThemeContext";
import { formatQuantity } from "../../utils/inventoryUtils";

type Props = {
  value: string | number;
  onIncrement: () => void;
  onDecrement: () => void;
  onChangeValue?: (next: string) => void;
  min?: number;
  max?: number;
  editable?: boolean;
  disabled?: boolean;
  unit?: string;
  size?: "sm" | "md";
  placeholder?: string;
  decreaseLabel?: string;
  increaseLabel?: string;
};

export default function QuantityStepper({
  value,
  onIncrement,
  onDecrement,
  onChangeValue,
  min = 1,
  max,
  editable = false,
  disabled = false,
  unit,
  size = "md",
  placeholder = "1",
  decreaseLabel = "Decrease quantity",
  increaseLabel = "Increase quantity",
}: Props) {
  const { colors } = useTheme();
  const numericValue =
    typeof value === "number" ? value : Number(String(value).trim());
  const hasValidNumber = Number.isFinite(numericValue);

  const isDecrementDisabled =
    disabled || (hasValidNumber && numericValue <= min);
  const isIncrementDisabled =
    disabled || (max !== undefined && hasValidNumber && numericValue >= max);

  const isSmall = size === "sm";
  const displayValue =
    typeof value === "number" ? formatQuantity(value) : value;

  return (
    <View style={[styles.container, isSmall && styles.containerSm]}>
      <Pressable
        style={[
          styles.stepButton,
          isSmall && styles.stepButtonSm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          isDecrementDisabled && styles.stepButtonDisabled,
        ]}
        onPress={onDecrement}
        disabled={isDecrementDisabled}
        accessibilityRole="button"
        accessibilityLabel={decreaseLabel}
        accessibilityState={{ disabled: isDecrementDisabled }}
      >
        <Text
          style={[
            styles.stepText,
            isSmall && styles.stepTextSm,
            { color: colors.text },
          ]}
        >
          −
        </Text>
      </Pressable>

      {editable && onChangeValue ? (
        <View
          style={[
            styles.inputWrapper,
            isSmall && styles.inputWrapperSm,
            {
              backgroundColor: disabled ? colors.background : colors.surface,
              borderColor: colors.border,
            },
            disabled && styles.inputDisabled,
          ]}
        >
          <TextInput
            style={[
              styles.input,
              isSmall && styles.inputSm,
              { color: disabled ? colors.muted : colors.text },
            ]}
            value={displayValue}
            onChangeText={onChangeValue}
            editable={!disabled}
            keyboardType="decimal-pad"
            returnKeyType="done"
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            textAlign="center"
            accessibilityState={{ disabled }}
          />
          {unit ? (
            <Text
              style={[
                styles.unitSuffix,
                isSmall && styles.unitSuffixSm,
                { color: colors.muted },
              ]}
            >
              {unit}
            </Text>
          ) : null}
        </View>
      ) : (
        <View
          style={[
            styles.valueBox,
            isSmall && styles.valueBoxSm,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.valueText,
              isSmall && styles.valueTextSm,
              { color: colors.text },
            ]}
            numberOfLines={1}
          >
            {displayValue}
            {unit ? ` ${unit}` : ""}
          </Text>
        </View>
      )}

      <Pressable
        style={[
          styles.stepButton,
          isSmall && styles.stepButtonSm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          isIncrementDisabled && styles.stepButtonDisabled,
        ]}
        onPress={onIncrement}
        disabled={isIncrementDisabled}
        accessibilityRole="button"
        accessibilityLabel={increaseLabel}
        accessibilityState={{ disabled: isIncrementDisabled }}
      >
        <Text
          style={[
            styles.stepText,
            isSmall && styles.stepTextSm,
            { color: colors.text },
          ]}
        >
          +
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  containerSm: {
    gap: 6,
  },
  stepButton: {
    width: 44,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepButtonSm: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  stepButtonDisabled: {
    opacity: 0.4,
  },
  stepText: {
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 26,
  },
  stepTextSm: {
    fontSize: 18,
    lineHeight: 21,
  },
  inputWrapper: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    gap: 4,
  },
  inputWrapperSm: {
    flex: 0,
    minWidth: 64,
    minHeight: 34,
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  inputDisabled: {
    opacity: 0.75,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 10,
  },
  inputSm: {
    fontSize: 14,
    paddingVertical: 4,
  },
  unitSuffix: {
    fontSize: 13,
    fontWeight: "600",
  },
  unitSuffixSm: {
    fontSize: 11,
  },
  valueBox: {
    minWidth: 72,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  valueBoxSm: {
    minWidth: 46,
    minHeight: 34,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  valueText: {
    fontSize: 16,
    fontWeight: "700",
  },
  valueTextSm: {
    fontSize: 13,
  },
});

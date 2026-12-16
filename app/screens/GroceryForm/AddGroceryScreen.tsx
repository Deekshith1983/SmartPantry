import React from "react";
import { Text, StyleSheet } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "AddGrocery">;

export default function AddGroceryScreen({ route }: Props) {
  const { colors } = useTheme();
  const itemId = route.params?.itemId;

  return (
    <ScreenContainer>
      <SectionHeading
        title={itemId ? "Edit Grocery" : "Add Grocery"}
        subtitle="This is where we'll build the grocery form"
      />
      <Text style={[styles.message, { color: colors.muted }]}>
        {itemId
          ? `Editing grocery item ID: ${itemId}`
          : "Your grocery form will be implemented in Phase 4."}
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  message: {
    fontSize: 15,
    lineHeight: 24,
    marginTop: 20,
  },
});

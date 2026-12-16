import React, { use } from "react";
import { Text, StyleSheet } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";
import { useTheme } from "../../context/ThemeContext";
import type { RootStackParamList } from "../../navigation/types";

export default function PantryScreen() {
  const { colors } = useTheme();

  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <ScreenContainer>
      <SectionHeading
        title="My Pantry"
        subtitle="Manage all your grocery items in one place."
      />

      <AppButton
        title="+ Add New Item"
        onPress={() => navigation.navigate("AddGrocery")}
      />

      <Text style={[styles.empty, { color: colors.muted }]}>
        Your pantry is empty.
        {"\n\n"}
        Add your first grocery item to get started.
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  empty: {
    textAlign: "center",
    fontSize: 15,
    lineHeight: 24,
    marginTop: 80,
  },
});

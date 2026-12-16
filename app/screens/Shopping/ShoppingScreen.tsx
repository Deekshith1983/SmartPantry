import React from "react";
import { Text, StyleSheet } from "react-native";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";

export default function ShoppingScreen() {
  const { colors } = useTheme();

  return (
    <ScreenContainer>
      <SectionHeading
        title="Shopping Lists"
        subtitle="Plan your next grocery purchase"
      />
      <Text style={[styles.empty, { color: colors.muted }]}>
        No Shopping lists create yet.
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  empty: {
    textAlign: "center",
    marginTop: 80,
    fontSize: 15,
  },
});

import React from "react";
import { Text, StyleSheet } from "react-native";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import { useTheme } from "../../context/ThemeContext";

export default function StatisticsScreen() {
  const { colors } = useTheme();

  return (
    <ScreenContainer>
      <SectionHeading
        title="Statistics"
        subtitle="Understand your grocery consumption and food waste"
      />
      <Text style={[styles.empty, { color: colors.muted }]}>
        Your consumption and waste statistics will appear here.
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  empty: {
    textAlign: "center",
    marginTop: 80,
    fontSize: 15,
    lineHeight: 24,
  },
});

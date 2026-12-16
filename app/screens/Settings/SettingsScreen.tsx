import React from "react";
import { Text, StyleSheet } from "react-native";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";
import { useTheme } from "../../context/ThemeContext";

export default function SettingsScreen() {
  const { colors, isDark, toggleTheme } = useTheme();

  return (
    <ScreenContainer>
      <SectionHeading
        title="Settings"
        subtitle="Customize your Smart Pantry experience"
      />

      <Text style={[styles.label, { color: colors.text }]}>Appearance</Text>
      <AppButton
        title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        onPress={toggleTheme}
      />
      <Text style={[styles.note, { color: colors.muted }]}>
        Your theme preference will be saved permanently in a later phase.
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 8,
  },

  description: {
    fontSize: 14,
    marginBottom: 20,
  },

  note: {
    marginTop: 20,
    lineHeight: 22,
  },
});

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";
import { useTheme } from "../../context/ThemeContext";
import type { RootStackParamList } from "../../navigation/types";

export default function DashboardScreen() {
  const { colors } = useTheme();

  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <ScreenContainer>
      <SectionHeading
        title="Good Day"
        subtitle="Welcome to your Smart Pantry. Let's reduce food waste together."
      />
      <AppButton
        title="+ Add Grocery"
        onPress={() => navigation.navigate("AddGrocery")}
      />
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Pantry Overview
      </Text>
      <View style={styles.cardRow}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.number, { color: colors.primary }]}>0</Text>
          <Text style={{ color: colors.muted }}>Total Items</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.number, { color: "#D97706" }]}>0</Text>
          <Text style={{ color: colors.muted }}>Expiring Soon</Text>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text style={[styles.number, { color: "#DC5555" }]}>0</Text>
        <Text style={{ color: colors.muted }}>Expired Items</Text>
      </View>

      <Text style={[styles.footer, { color: colors.muted }]}>
        Your pantry is waiting for its first grocery item!
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 19,
    fontWeight: "700",
    marginTop: 32,
    marginBottom: 16,
  },

  cardRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },

  card: {
    flex: 1,
    padding: 20,
    borderRadius: 16,
  },

  number: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 6,
  },

  footer: {
    textAlign: "center",
    marginTop: 28,
    fontSize: 14,
  },
});

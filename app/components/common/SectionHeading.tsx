import React from "react";
import { Text, StyleSheet } from "react-native";

import { useTheme } from "../../context/ThemeContext";

type SectionHeadingProps = {
  title: string;
  subtitle?: string;
};

export default function SectionHeading({
  title,
  subtitle,
}: SectionHeadingProps) {
  const { colors } = useTheme();

  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>

      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          {subtitle}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 26,
    fontWeight: "bold",
    marginBottom: 8,
  },

  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 24,
  },
});

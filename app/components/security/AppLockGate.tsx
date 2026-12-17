import React, { useEffect, useState } from "react";

import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme } from "../../context/ThemeContext";
import { isPinEnabled, verifyPin } from "../../services/pinService";

type Props = {
  children: React.ReactNode;
};

export default function AppLockGate({ children }: Props) {
  const { colors } = useTheme();

  const [isReady, setIsReady] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function checkPin() {
      try {
        setIsLocked(await isPinEnabled());
      } catch (error) {
        console.error("Unable to check PIN:", error);
      } finally {
        setIsReady(true);
      }
    }

    checkPin();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      async (nextState) => {
        if (nextState === "active") {
          try {
            setIsLocked(await isPinEnabled());
          } catch (error) {
            console.error("Unable to check PIN:", error);
          }
        } else if (nextState === "background") {
          const enabled = await isPinEnabled();

          if (enabled) {
            setIsLocked(true);
            setPin("");
            setError("");
          }
        }
      },
    );

    return () => subscription.remove();
  }, []);

  async function handleUnlock() {
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Enter your PIN.");
      return;
    }

    try {
      const valid = await verifyPin(pin);

      if (valid) {
        setIsLocked(false);
        setPin("");
        setError("");
      } else {
        setError("Incorrect PIN. Please try again.");
        setPin("");
      }
    } catch {
      setError("Unable to verify your PIN. Please try again.");
    }
  }

  if (!isReady) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]} />
    );
  }

  if (!isLocked) {
    return <>{children}</>;
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View style={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>
          Smart Pantry is Locked
        </Text>

        <Text style={[styles.description, { color: colors.muted }]}>
          Enter your PIN to continue.
        </Text>

        <TextInput
          value={pin}
          onChangeText={(value) => {
            setPin(value.replace(/\D/g, "").slice(0, 6));
            setError("");
          }}
          placeholder="Enter PIN"
          placeholderTextColor={colors.muted}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          onPress={handleUnlock}
          style={[styles.button, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.buttonText}>Unlock</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  content: {
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    textAlign: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 20,
    textAlign: "center",
    letterSpacing: 8,
  },
  error: {
    color: "#DC2626",
    textAlign: "center",
  },
  button: {
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 16,
  },
});

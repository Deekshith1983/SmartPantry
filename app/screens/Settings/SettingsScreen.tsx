import React, { useEffect, useState } from "react";

import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { Picker } from "@react-native-picker/picker";
import { useSQLiteContext } from "expo-sqlite";

import ScreenContainer from "../../components/common/ScreenContainer";
import SectionHeading from "../../components/common/SectionHeading";
import AppButton from "../../components/common/AppButton";

import { useTheme } from "../../context/ThemeContext";

import {
  getAppPreferences,
  saveReminderPreferences,
} from "../../services/preferenceService";

import {
  isPinEnabled,
  savePin,
  verifyPin,
  removePin,
} from "../../services/pinService";

import { scheduleExpiryNotifications } from "../../services/notificationService";

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { colors, isDark, toggleTheme } = useTheme();

  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [reminderDays, setReminderDays] = useState(3);
  const [isPinSet, setIsPinSet] = useState(false);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [isSavingPin, setIsSavingPin] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const preferences = await getAppPreferences();

        setRemindersEnabled(preferences.expiryRemindersEnabled);
        setReminderDays(preferences.expiryReminderDays);

        setIsPinSet(await isPinEnabled());
      } catch {
        Alert.alert("Error", "Unable to load your settings.");
      }
    }

    loadSettings();
  }, []);

  async function handleReminderChange(enabled: boolean) {
    if (isSavingReminder) return;

    setRemindersEnabled(enabled);
    setIsSavingReminder(true);

    try {
      await saveReminderPreferences(enabled, reminderDays);

      await scheduleExpiryNotifications(db, enabled, reminderDays);

      if (enabled) {
        Alert.alert(
          "Reminders Enabled",
          "Expiry reminders have been scheduled where applicable.",
        );
      }
    } catch (error) {
      setRemindersEnabled(!enabled);

      Alert.alert(
        "Reminder Error",
        error instanceof Error
          ? error.message
          : "Unable to update expiry reminders.",
      );
    } finally {
      setIsSavingReminder(false);
    }
  }

  async function handleReminderDaysChange(value: number) {
    setReminderDays(value);

    try {
      await saveReminderPreferences(remindersEnabled, value);

      if (remindersEnabled) {
        await scheduleExpiryNotifications(db, true, value);
      }
    } catch {
      Alert.alert("Error", "Unable to update the reminder schedule.");
    }
  }

  async function handleSavePin() {
    if (isSavingPin) return;

    if (!/^\d{4,6}$/.test(newPin)) {
      Alert.alert("Invalid PIN", "Enter a PIN containing 4 to 6 digits.");
      return;
    }

    if (newPin !== confirmPin) {
      Alert.alert("PIN Mismatch", "The new PINs do not match.");
      return;
    }

    setIsSavingPin(true);

    try {
      if (isPinSet) {
        const valid = await verifyPin(currentPin);

        if (!valid) {
          Alert.alert("Incorrect PIN", "Your current PIN is incorrect.");
          return;
        }
      }

      await savePin(newPin);

      setIsPinSet(true);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");

      Alert.alert(
        "Success",
        isPinSet ? "Your PIN has been changed." : "App lock is now enabled.",
      );
    } catch {
      Alert.alert("Error", "Unable to save your PIN.");
    } finally {
      setIsSavingPin(false);
    }
  }

  async function handleRemovePin() {
    if (isSavingPin) return;

    if (!currentPin) {
      Alert.alert("PIN Required", "Enter your current PIN first.");
      return;
    }

    setIsSavingPin(true);

    try {
      const valid = await verifyPin(currentPin);

      if (!valid) {
        Alert.alert("Incorrect PIN", "Your current PIN is incorrect.");
        return;
      }

      await removePin();

      setIsPinSet(false);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");

      Alert.alert("Success", "App lock has been disabled.");
    } catch {
      Alert.alert("Error", "Unable to remove your PIN.");
    } finally {
      setIsSavingPin(false);
    }
  }

  const inputStyle = [
    styles.input,
    {
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
  ];

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <SectionHeading
          title="Settings"
          subtitle="Customize your Smart Pantry experience"
        />

        {/* Appearance */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Appearance
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.settingText}>
              <Text style={[styles.label, { color: colors.text }]}>
                Dark Mode
              </Text>

              <Text style={[styles.note, { color: colors.muted }]}>
                Choose the appearance of your app.
              </Text>
            </View>

            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
            />
          </View>
        </View>

        {/* Expiry Reminders */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Expiry Reminders
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.settingText}>
              <Text style={[styles.label, { color: colors.text }]}>
                Enable Reminders
              </Text>

              <Text style={[styles.note, { color: colors.muted }]}>
                Receive notifications before groceries expire.
              </Text>
            </View>

            <Switch
              value={remindersEnabled}
              onValueChange={handleReminderChange}
              disabled={isSavingReminder}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
            />
          </View>

          <Text style={[styles.label, { color: colors.text }]}>
            Remind me before expiry
          </Text>

          <View
            style={[
              styles.pickerContainer,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Picker
              selectedValue={reminderDays}
              enabled={remindersEnabled}
              onValueChange={(value) => handleReminderDaysChange(Number(value))}
              style={{ color: colors.text }}
              dropdownIconColor={colors.text}
            >
              <Picker.Item label="1 day before" value={1} />
              <Picker.Item label="2 days before" value={2} />
              <Picker.Item label="3 days before" value={3} />
              <Picker.Item label="5 days before" value={5} />
              <Picker.Item label="7 days before" value={7} />
            </Picker>
          </View>

          <Text style={[styles.note, { color: colors.muted }]}>
            Notifications are scheduled for 9:00 AM on the selected reminder
            date. Your device must allow Smart Pantry notifications.
          </Text>
        </View>

        {/* App Lock */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            App Lock
          </Text>

          <Text style={[styles.note, { color: colors.muted }]}>
            {isPinSet
              ? "Your app is protected with a PIN."
              : "Set a PIN to protect access to Smart Pantry."}
          </Text>

          {isPinSet && (
            <>
              <Text style={[styles.label, { color: colors.text }]}>
                Current PIN
              </Text>

              <TextInput
                value={currentPin}
                onChangeText={(value) =>
                  setCurrentPin(value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Enter current PIN"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                style={inputStyle}
              />
            </>
          )}

          <Text style={[styles.label, { color: colors.text }]}>
            {isPinSet ? "New PIN" : "Create PIN"}
          </Text>

          <TextInput
            value={newPin}
            onChangeText={(value) =>
              setNewPin(value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="Enter 4–6 digit PIN"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={inputStyle}
          />

          <Text style={[styles.label, { color: colors.text }]}>
            Confirm PIN
          </Text>

          <TextInput
            value={confirmPin}
            onChangeText={(value) =>
              setConfirmPin(value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="Re-enter PIN"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={inputStyle}
          />

          <AppButton
            title={isPinSet ? "Change PIN" : "Enable App Lock"}
            onPress={handleSavePin}
          />

          {isPinSet && (
            <AppButton title="Remove App Lock" onPress={handleRemovePin} />
          )}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
    gap: 24,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  settingText: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 15,
    fontWeight: "600",
  },
  note: {
    fontSize: 13,
    lineHeight: 20,
  },
  pickerContainer: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 16,
  },
});

import AsyncStorage from "@react-native-async-storage/async-storage";

const THEME_KEY = "smart_pantry_theme";
const REMINDER_ENABLED_KEY = "expiry_reminder_enabled";
const REMINDER_DAYS_KEY = "expiry_reminder_days";

export type AppPreferences = {
  isDark: boolean;
  expiryRemindersEnabled: boolean;
  expiryReminderDays: number;
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  isDark: false,
  expiryRemindersEnabled: true,
  expiryReminderDays: 3,
};

export async function getAppPreferences(): Promise<AppPreferences> {
  const [theme, reminderEnabled, reminderDays] = await Promise.all([
    AsyncStorage.getItem(THEME_KEY),
    AsyncStorage.getItem(REMINDER_ENABLED_KEY),
    AsyncStorage.getItem(REMINDER_DAYS_KEY),
  ]);

  return {
    isDark: theme === "dark",
    expiryRemindersEnabled:
      reminderEnabled === null
        ? DEFAULT_PREFERENCES.expiryRemindersEnabled
        : reminderEnabled === "true",
    expiryReminderDays: reminderDays
      ? Number(reminderDays)
      : DEFAULT_PREFERENCES.expiryReminderDays,
  };
}

export async function saveThemePreference(isDark: boolean) {
  await AsyncStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
}

export async function saveReminderPreferences(enabled: boolean, days: number) {
  await Promise.all([
    AsyncStorage.setItem(REMINDER_ENABLED_KEY, String(enabled)),
    AsyncStorage.setItem(REMINDER_DAYS_KEY, String(days)),
  ]);
}

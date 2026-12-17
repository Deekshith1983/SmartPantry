
import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";

import { getPantryItems } from "../repositories/pantryRepository";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function scheduleExpiryNotifications(
  db: SQLiteDatabase,
  enabled: boolean,
  reminderDays: number,
): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!enabled) return;

    // Request notification permission.
    const permission = await Notifications.getPermissionsAsync();

    let granted = permission.granted;

    if (!granted) {
      const requested =
        await Notifications.requestPermissionsAsync();

      granted = requested.granted;
    }

    if (!granted) {
      console.log("Notification permission was not granted.");
      return;
    }

    const items = await getPantryItems(db);
    const now = new Date();

    for (const item of items) {
      const [year, month, day] = item.expiry_date
        .split("-")
        .map(Number);

      const reminderDate = new Date(
        year,
        month - 1,
        day - reminderDays,
        9,
        0,
        0,
      );

      if (reminderDate.getTime() <= now.getTime()) {
        continue;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Grocery expiry reminder",
          body: `${item.name} is approaching its expiry date.`,
          data: {
            pantryItemId: item.id,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminderDate,
          // Omitting channelId lets Android use Expo's built-in fallback channel.
        },
      });
    }
  } catch (error) {
    console.error("Expiry notification scheduling failed:", error);
    throw error;
  }
}

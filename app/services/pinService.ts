import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";

const PIN_KEY = "smart_pantry_pin_hash";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`,
  );
}

export async function isPinEnabled(): Promise<boolean> {
  const storedPin = await SecureStore.getItemAsync(PIN_KEY);
  return storedPin !== null;
}

export async function savePin(pin: string): Promise<void> {
  const salt = bytesToHex(Crypto.getRandomBytes(16));
  const hash = await hashPin(pin, salt);

  await SecureStore.setItemAsync(PIN_KEY, `${salt}:${hash}`);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const storedValue = await SecureStore.getItemAsync(PIN_KEY);

  if (!storedValue) return false;

  const [salt, storedHash] = storedValue.split(":");

  if (!salt || !storedHash) return false;

  const enteredHash = await hashPin(pin, salt);

  return enteredHash === storedHash;
}

export async function removePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
}

import type { UnitQuantity } from "../models/pantryItem";

export const PACKAGE_UNITS = ["pack", "bottle", "pcs", "box", "bag"] as const;
export const NET_WEIGHT_UNITS = ["g", "kg", "ml", "L"] as const;

const PACKAGE_UNIT_ALIASES: Record<string, string> = {
  pack: "pack",
  packs: "pack",
  packet: "pack",
  packets: "pack",
  bottle: "bottle",
  bottles: "bottle",
  pc: "pcs",
  pcs: "pcs",
  piece: "pcs",
  pieces: "pcs",
  box: "box",
  boxes: "box",
  bag: "bag",
  bags: "bag",
};

const NET_WEIGHT_UNIT_ALIASES: Record<string, string> = {
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kgs: "kg",
  kilogram: "kg",
  kilograms: "kg",
  ml: "ml",
  milliliter: "ml",
  milliliters: "ml",
  millilitre: "ml",
  millilitres: "ml",
  l: "L",
  lt: "L",
  ltr: "L",
  liter: "L",
  liters: "L",
  litre: "L",
  litres: "L",
};

const WEIGHT_OR_VOLUME_KEYS = new Set(Object.keys(NET_WEIGHT_UNIT_ALIASES));

/**
 * Trims leading/trailing whitespace and collapses internal runs of spaces.
 * Keeps original casing for display.
 */
export function normalizeDisplayText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Canonical comparison key for names and categories.
 */
export function normalizeKeyPart(value: string): string {
  return normalizeDisplayText(value).toLowerCase();
}

/**
 * Canonicalizes a package type unit (e.g. "packs" -> "pack", "bottles" -> "bottle").
 * Weight/volume units (g, kg, ml, L) map to "pack" because inventory is package-based.
 */
export function normalizePackageUnit(unit: string): string {
  const cleaned = normalizeDisplayText(unit);
  if (!cleaned) {
    return "pack";
  }

  const lower = cleaned.toLowerCase();
  if (WEIGHT_OR_VOLUME_KEYS.has(lower)) {
    return "pack";
  }

  return PACKAGE_UNIT_ALIASES[lower] ?? cleaned;
}

/**
 * Canonicalizes a net weight/volume unit (g, kg, ml, L). Returns null when empty.
 */
export function normalizeNetWeightUnit(unit?: string | null): string | null {
  if (typeof unit !== "string") {
    return null;
  }

  const cleaned = normalizeDisplayText(unit);
  if (!cleaned) {
    return null;
  }

  return NET_WEIGHT_UNIT_ALIASES[cleaned.toLowerCase()] ?? cleaned;
}

/**
 * Returns true if the unit string represents a weight or volume measurement.
 */
export function isWeightOrVolumeUnit(unit?: string | null): boolean {
  if (typeof unit !== "string") {
    return false;
  }

  return WEIGHT_OR_VOLUME_KEYS.has(normalizeDisplayText(unit).toLowerCase());
}

/**
 * Canonicalizes a general unit alias (package or net weight).
 */
export function normalizeUnit(unit: string): string {
  const cleaned = normalizeDisplayText(unit);
  if (!cleaned) {
    return "";
  }

  const lower = cleaned.toLowerCase();
  return PACKAGE_UNIT_ALIASES[lower] ?? NET_WEIGHT_UNIT_ALIASES[lower] ?? cleaned;
}

/**
 * Canonicalizes a batch or lot code. Returns null when empty.
 */
export function normalizeBatchCode(value?: string | null): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = normalizeDisplayText(value);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Rounds numeric measurements (such as net weight) to 3 decimal places to avoid float drift.
 */
export function roundQuantity(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

/**
 * Parses and validates a whole-number package count.
 */
export function parsePackageQuantity(value: string | number): number | null {
  const numeric =
    typeof value === "number" ? value : Number(String(value).trim());

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric <= 0) {
    return null;
  }

  return numeric;
}

/**
 * Formats a numeric quantity or net weight cleanly without trailing noise.
 */
export function formatQuantity(quantity: number): string {
  const rounded = roundQuantity(quantity);

  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

/**
 * Formats a package count with singular/plural label, e.g. "1 pack", "2 packs", "3 bottles".
 */
export function formatPackCount(count: number, unit = "pack"): string {
  const safeCount = Math.round(count);
  const canonical = normalizePackageUnit(unit);

  if (canonical === "pcs") {
    return `${safeCount} ${safeCount === 1 ? "pc" : "pcs"}`;
  }

  if (canonical === "box") {
    return `${safeCount} ${safeCount === 1 ? "box" : "boxes"}`;
  }

  const plural = safeCount === 1 ? canonical : `${canonical}s`;
  return `${safeCount} ${plural}`;
}

/**
 * Formats net weight per pack, e.g. "35 g", "500 ml". Returns null if unavailable.
 */
export function formatNetWeight(
  netWeight?: number | null,
  netWeightUnit?: string | null,
): string | null {
  if (
    netWeight === undefined ||
    netWeight === null ||
    !Number.isFinite(netWeight) ||
    netWeight <= 0
  ) {
    return null;
  }

  const unit = normalizeNetWeightUnit(netWeightUnit);
  if (!unit) {
    return null;
  }

  return `${formatQuantity(netWeight)} ${unit}`;
}

/**
 * Canonical comparison key for net weight per pack (used in SQLite UNIQUE / batch matching).
 */
export function buildNetWeightKey(
  netWeight?: number | null,
  netWeightUnit?: string | null,
): string {
  if (
    netWeight === undefined ||
    netWeight === null ||
    !Number.isFinite(netWeight) ||
    netWeight <= 0
  ) {
    return "";
  }

  const unit = normalizeNetWeightUnit(netWeightUnit);
  if (!unit) {
    return "";
  }

  return `${roundQuantity(netWeight)}:${unit.toLowerCase()}`;
}

/**
 * Formats a list of per-package-type totals, e.g. "2 packs · 1 bottle".
 */
export function formatUnitQuantities(values: UnitQuantity[]): string {
  if (values.length === 0) {
    return "0";
  }

  return values
    .map(({ quantity, unit }) => formatPackCount(quantity, unit))
    .join(" · ");
}

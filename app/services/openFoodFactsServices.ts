export type GroceryProduct = {
  code: string;
  name: string;
  /** Net weight or volume of ONE package/unit (e.g. "35" for "35 g"). Never the pack count. */
  netWeight: string;
  netWeightProvided: boolean;
  /** Measurement unit of netWeight (e.g. "g", "kg", "ml", "L"). */
  netWeightUnit: string;
  netWeightUnitProvided: boolean;
  /** Package type used for inventory counting (e.g. "pack", "bottle", "pcs"). */
  packageUnit: string;
  servingDescription: string;
  servingWeightGrams: number | null;
  category: string;
  categoryLocked: boolean;
};

type ApiRecord = Record<string, unknown>;

const API_BASE_URL = "https://api.myfooddata.com/v1";
const productCategories = [
  "Fruits",
  "Vegetables",
  "Dairy",
  "Meat & Seafood",
  "Grains & Bakery",
  "Beverages",
  "Snacks",
  "Frozen",
  "Other",
];

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getServingDescription(value: unknown): string {
  if (!isRecord(value)) {
    return "";
  }

  return getString(value.description);
}

function getServingWeight(value: unknown): number | null {
  if (!isRecord(value)) {
    return null;
  }

  return getNumber(value.weight_grams);
}

function getProductQuantity(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return String(value);
  }

  if (typeof value !== "string") {
    return "";
  }

  const parsed = extractQuantityAndUnit(value);
  if (parsed.quantity) {
    return parsed.quantity;
  }

  return /^\d+(?:\.\d+)?$/.test(value.trim()) ? value.trim() : "";
}

function normalizeUnit(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }

  const normalized = value.trim().toLowerCase();
  const unitMap: Record<string, string> = {
    kg: "kg",
    kgs: "kg",
    kilogram: "kg",
    kilograms: "kg",
    g: "g",
    gram: "g",
    grams: "g",
    ml: "ml",
    milliliter: "ml",
    milliliters: "ml",
    millilitre: "ml",
    millilitres: "ml",
    l: "L",
    liter: "L",
    liters: "L",
    litre: "L",
    litres: "L",
    pc: "pcs",
    pcs: "pcs",
    piece: "pcs",
    pieces: "pcs",
    pack: "pack",
    packs: "pack",
    bottle: "bottle",
    bottles: "bottle",
  };

  return unitMap[normalized] ?? "";
}

/** Extracts a quantity and supported unit from product or serving text. */
function extractQuantityAndUnit(description: string): {
  quantity: string;
  unit: string;
} {
  if (!description) {
    return { quantity: "", unit: "" };
  }

  const pattern =
    /(\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|grams?|g|milliliters?|millilitres?|ml|liters?|litres?|l|pieces?|pcs?|packs?|bottles?)(?![a-z])/i;

  const match = description.match(pattern);

  if (!match) {
    return { quantity: "", unit: "" };
  }

  const quantity = match[1];
  const rawUnit = match[2].toLowerCase();

  let unit = "";

  if (["kg", "kgs", "kilogram", "kilograms"].includes(rawUnit)) {
    unit = "kg";
  } else if (["g", "gram", "grams"].includes(rawUnit)) {
    unit = "g";
  } else if (
    ["ml", "milliliter", "milliliters", "millilitre", "millilitres"].includes(
      rawUnit,
    )
  ) {
    unit = "ml";
  } else if (["l", "liter", "liters", "litre", "litres"].includes(rawUnit)) {
    unit = "L";
  } else if (["piece", "pieces", "pc", "pcs"].includes(rawUnit)) {
    unit = "pcs";
  } else if (["pack", "packs"].includes(rawUnit)) {
    unit = "pack";
  } else if (["bottle", "bottles"].includes(rawUnit)) {
    unit = "bottle";
  }

  return {
    quantity: unit ? quantity : "",
    unit,
  };
}

/**
 * MyFoodData search results do not consistently provide the
 * application's grocery categories. Infer a category locally.
 */
function getProductCategory(name: string): string {
  const value = name.toLowerCase();

  const matches = (keywords: string[]) =>
    keywords.some((keyword) => value.includes(keyword));

  if (
    matches([
      "milk",
      "curd",
      "yogurt",
      "yoghurt",
      "cheese",
      "paneer",
      "butter",
      "ghee",
      "cream",
      "lassi",
      "buttermilk",
    ])
  ) {
    return "Dairy";
  }

  if (
    matches([
      "apple",
      "banana",
      "mango",
      "orange",
      "grape",
      "papaya",
      "pineapple",
      "watermelon",
      "muskmelon",
      "guava",
      "pear",
      "strawberry",
      "pomegranate",
      "lemon",
      "kiwi",
      "fruit",
    ])
  ) {
    return "Fruits";
  }

  if (
    matches([
      "potato",
      "tomato",
      "onion",
      "carrot",
      "cabbage",
      "cauliflower",
      "spinach",
      "broccoli",
      "cucumber",
      "brinjal",
      "eggplant",
      "capsicum",
      "pepper",
      "beans",
      "peas",
      "beetroot",
      "radish",
      "vegetable",
      "okra",
      "ladyfinger",
    ])
  ) {
    return "Vegetables";
  }

  if (
    matches([
      "chicken",
      "mutton",
      "fish",
      "prawn",
      "shrimp",
      "crab",
      "meat",
      "beef",
      "pork",
      "seafood",
      "egg",
    ])
  ) {
    return "Meat & Seafood";
  }

  if (
    matches([
      "bread",
      "atta",
      "flour",
      "rice",
      "wheat",
      "oats",
      "pasta",
      "noodle",
      "cereal",
      "corn",
      "maida",
      "semolina",
      "sooji",
      "rava",
      "grain",
      "kulcha",
    ])
  ) {
    return "Grains & Bakery";
  }

  if (
    matches([
      "juice",
      "water",
      "coffee",
      "tea",
      "drink",
      "beverage",
      "soda",
      "soft drink",
      "cola",
      "energy drink",
    ])
  ) {
    return "Beverages";
  }

  if (
    matches([
      "chips",
      "biscuit",
      "cookie",
      "chocolate",
      "candy",
      "namkeen",
      "snack",
      "popcorn",
      "cracker",
      "mixture",
    ])
  ) {
    return "Snacks";
  }

  if (matches(["frozen", "ice cream", "frozen food"])) {
    return "Frozen";
  }

  return "";
}

function getServing(data: ApiRecord): unknown {
  if (Array.isArray(data.servings)) {
    const defaultServing = data.servings.find(
      (item) => isRecord(item) && item.is_default === true,
    );

    return defaultServing ?? data.servings[0] ?? data.serving;
  }

  return data.serving;
}

function getApiProductCategory(data: ApiRecord): string {
  const rawValues = [
    data.category,
    data.categories,
    data.category_name,
    data.food_category,
    data.food_category_name,
    data.food_category_description,
  ];

  function collectCategoryNames(value: unknown): string[] {
    if (typeof value === "string") {
      return value.trim() ? [value] : [];
    }

    if (Array.isArray(value)) {
      return value.flatMap(collectCategoryNames);
    }

    if (!isRecord(value)) {
      return [];
    }

    return [
      value.name,
      value.label,
      value.description,
      value.category,
    ].flatMap(collectCategoryNames);
  }

  const values = rawValues.flatMap(collectCategoryNames);

  for (const value of values) {
    const normalized = value.trim().toLowerCase();
    const category = productCategories.find(
      (item) => item.toLowerCase() === normalized,
    );

    if (category) {
      return category;
    }

    if (/fruit/.test(normalized)) return "Fruits";
    if (/vegetable|legume/.test(normalized)) return "Vegetables";
    if (/dairy|milk|cheese|yogurt/.test(normalized)) return "Dairy";
    if (/meat|fish|seafood/.test(normalized)) return "Meat & Seafood";
    if (/bread|cereal|grain|rice|pasta|bakery/.test(normalized))
      return "Grains & Bakery";
    if (/beverage|drink|juice|water/.test(normalized)) return "Beverages";
    if (/snack|chocolate|candy|sweet/.test(normalized)) return "Snacks";
    if (/frozen/.test(normalized)) return "Frozen";
  }

  return values.length > 0 ? "Other" : "";
}

function mapProduct(data: ApiRecord): GroceryProduct | null {
  const rawId = data.fdc_id;

  const code =
    typeof rawId === "number" || typeof rawId === "string" ? String(rawId) : "";

  const name = getString(data.name).trim();

  if (!code || !name) {
    return null;
  }

  const serving = getServing(data);
  const servingDescription = getServingDescription(serving);
  const servingMeasurement = extractQuantityAndUnit(servingDescription);
  const servingWeightGrams = getServingWeight(serving);
  const explicitQuantity = getProductQuantity(data.quantity);
  const explicitMeasurement = extractQuantityAndUnit(getString(data.quantity));
  const explicitUnit = normalizeUnit(data.unit);

  const rawMeasurementUnit =
    explicitUnit || explicitMeasurement.unit || servingMeasurement.unit;
  const rawMeasurementValue =
    explicitQuantity ||
    explicitMeasurement.quantity ||
    servingMeasurement.quantity;

  const isWeightOrVolumeUnit = ["g", "kg", "ml", "L"].includes(
    rawMeasurementUnit,
  );
  const isPackageTypeUnit = ["pcs", "pack", "bottle"].includes(
    rawMeasurementUnit,
  );

  // Treat weight/volume values from the API (e.g. "35 g", "500 ml") as the
  // net weight per pack, NOT the inventory quantity to consume by gram.
  let netWeight = "";
  let netWeightUnit = "";
  if (isWeightOrVolumeUnit && rawMeasurementValue) {
    netWeight = rawMeasurementValue;
    netWeightUnit = rawMeasurementUnit;
  } else if (servingWeightGrams !== null && servingWeightGrams > 0) {
    netWeight = String(servingWeightGrams);
    netWeightUnit = "g";
  }

  const packageUnit = isPackageTypeUnit ? rawMeasurementUnit : "pack";

  const apiCategory = getApiProductCategory(data);
  const inferredCategory = getProductCategory(name);
  const productCategory = apiCategory || inferredCategory;

  return {
    code,
    name,
    netWeight,
    netWeightProvided: Boolean(netWeight),
    netWeightUnit,
    netWeightUnitProvided: Boolean(netWeightUnit),
    packageUnit,
    servingDescription,
    servingWeightGrams,
    category: productCategory || "Other",
    categoryLocked: Boolean(productCategory),
  };
}

async function requestMyFoodData(path: string): Promise<unknown> {
  const apiKey = process.env.EXPO_PUBLIC_MYFOODDATA_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "MyFoodData API key is missing. Check EXPO_PUBLIC_MYFOODDATA_API_KEY in your .env file.",
    );
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!response.ok) {
    throw new Error(
      `MyFoodData request failed (${response.status}). Please try again.`,
    );
  }

  return response.json() as Promise<unknown>;
}

/**
 * Searches MyFoodData and returns only the fields required
 * by the Add Grocery form.
 *
 * This is the only API function needed by ProductSearch.
 */
export async function searchFoodProducts(
  searchTerm: string,
): Promise<GroceryProduct[]> {
  const query = searchTerm.trim();

  if (query.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    q: query,
    limit: "10",
    page: "1",
  });

  const data = await requestMyFoodData(`/search?${params.toString()}`);

  if (!isRecord(data) || !Array.isArray(data.results)) {
    throw new Error("MyFoodData returned an invalid search response.");
  }

  return data.results
    .filter(isRecord)
    .map(mapProduct)
    .filter((product): product is GroceryProduct => product !== null);
}

export type OpenFoodFactsProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  categories?: string;
  image_front_url?: string;
  nutrition_grades?: string;
  nutriments?: {
    "energy-kcal_100g"?: number;
    proteins_100g?: number;
    carbohydrates_100g?: number;
    fat_100g?: number;
    sugars_100g?: number;
    salt_100g?: number;
  };
};

type OpenFoodFactsResponse = {
  count?: number;
  products?: OpenFoodFactsProduct[];
};

export type GroceryProduct = {
  code: string;
  name: string;
  brand: string;
  quantity: string;
  image: string | null;
  category: string;
  nutritionGrade: string;
  nutrition: {
    energy: number | null;
    protein: number | null;
    carbohydrates: number | null;
    fat: number | null;
    sugars: number | null;
    salt: number | null;
  };
};

function mapCategory(categories = ""): string {
  const value = categories.toLowerCase();

  if (/fruit/.test(value)) return "Fruits";
  if (/vegetable|legume/.test(value)) return "Vegetables";
  if (/dairy|milk|cheese|yogurt/.test(value)) return "Dairy";
  if (/meat|fish|seafood/.test(value)) return "Meat & Seafood";
  if (/bread|cereal|grain|rice|pasta|bakery/.test(value))
    return "Grains & Bakery";
  if (/beverage|drink|juice|water/.test(value)) return "Beverages";
  if (/snack|chocolate|candy|sweet/.test(value)) return "Snacks";
  if (/frozen/.test(value)) return "Frozen";

  return "Other";
}

function mapProduct(product: OpenFoodFactsProduct): GroceryProduct | null {
  const name = product.product_name?.trim();

  if (!name) {
    return null;
  }

  const nutriments = product.nutriments ?? {};

  return {
    code: product.code ?? "",
    name,
    brand: product.brands ?? "",
    quantity: product.quantity ?? "",
    image: product.image_front_url ?? null,
    category: mapCategory(product.categories),
    nutritionGrade: product.nutrition_grades ?? "",
    nutrition: {
      energy: nutriments["energy-kcal_100g"] ?? null,
      protein: nutriments.proteins_100g ?? null,
      carbohydrates: nutriments.carbohydrates_100g ?? null,
      fat: nutriments.fat_100g ?? null,
      sugars: nutriments.sugars_100g ?? null,
      salt: nutriments.salt_100g ?? null,
    },
  };
}

export async function searchFoodProducts(
  searchTerm: string,
): Promise<GroceryProduct[]> {
  const query = searchTerm.trim();

  if (query.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    search_terms: query,
    search_simple: "1",
    action: "process",
    json: "1",
    page_size: "20",
    fields:
      "code,product_name,brands,quantity,categories,image_front_url,nutrition_grades,nutriments",
  });

  const response = await fetch(
    `https://world.openfoodfacts.org/cgi/search.pl?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "SmartPantry/1.0 ",
      },
    },
  );

  if (!response.ok) {
    throw new Error("Unable to connect to Open Food Facts.");
  }

  const data = (await response.json()) as OpenFoodFactsResponse;

  return (data.products ?? [])
    .map(mapProduct)
    .filter((product): product is GroceryProduct => product !== null);
}

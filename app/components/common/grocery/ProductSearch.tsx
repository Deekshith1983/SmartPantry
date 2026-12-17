import React, { useState } from "react";

import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useTheme } from "../../../context/ThemeContext";

import {
  GroceryProduct,
  searchFoodProducts,
} from "../../../services/openFoodFactsServices";

type Props = {
  onSelect: (product: GroceryProduct) => void;
};

export default function ProductSearch({ onSelect }: Props) {
  const { colors } = useTheme();

  const [searchTerm, setSearchTerm] = useState("");
  const [products, setProducts] = useState<GroceryProduct[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch() {
    if (searchTerm.trim().length < 2) {
      setError("Enter at least two characters.");
      return;
    }

    try {
      setIsLoading(true);
      setError("");
      setHasSearched(true);

      const results = await searchFoodProducts(searchTerm);

      setProducts(results);

      if (results.length === 0) {
        setError("No products found. Try another search.");
      }
    } catch (err) {
      setProducts([]);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while searching.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  function selectProduct(product: GroceryProduct) {
    onSelect(product);
    setProducts([]);
    setSearchTerm("");
    setHasSearched(false);
    setError("");
  }

  return (
    <View style={styles.container}>
      <Text style={[styles.heading, { color: colors.text }]}>
        Find a Product
      </Text>

      <Text style={[styles.description, { color: colors.muted }]}>
        Search Open Food Facts to automatically fill grocery details.
      </Text>

      <View style={styles.searchRow}>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          placeholder="Search milk, bread, rice..."
          placeholderTextColor={colors.muted}
          value={searchTerm}
          onChangeText={setSearchTerm}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />

        <Pressable
          style={[styles.searchButton, { backgroundColor: colors.primary }]}
          onPress={handleSearch}
          disabled={isLoading}
        >
          <Text style={styles.searchButtonText}>Search</Text>
        </Pressable>
      </View>

      {isLoading && (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={{ color: colors.muted }}>Searching products...</Text>
        </View>
      )}

      {!!error && !isLoading && <Text style={styles.error}>{error}</Text>}

      {!isLoading && hasSearched && products.length === 0 && !error && (
        <Text style={{ color: colors.muted }}>No products found.</Text>
      )}

      {products.map((product) => (
        <Pressable
          key={product.code || `${product.name}-${product.brand}`}
          style={[
            styles.productCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
          onPress={() => selectProduct(product)}
        >
          {product.image ? (
            <Image
              source={{ uri: product.image }}
              style={styles.productImage}
              resizeMode="contain"
            />
          ) : (
            <View
              style={[
                styles.imageFallback,
                { backgroundColor: colors.background },
              ]}
            >
              <Text style={{ color: colors.muted }}>No Image</Text>
            </View>
          )}

          <View style={styles.productDetails}>
            <Text style={[styles.productName, { color: colors.text }]}>
              {product.name}
            </Text>

            {!!product.brand && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Brand: {product.brand}
              </Text>
            )}

            {!!product.quantity && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Pack size: {product.quantity}
              </Text>
            )}

            <Text style={[styles.productInfo, { color: colors.muted }]}>
              Category: {product.category}
            </Text>

            {product.nutritionGrade && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Nutri-Score: {product.nutritionGrade.toUpperCase()}
              </Text>
            )}

            {product.nutrition.energy !== null && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Energy: {product.nutrition.energy} kcal / 100 g
              </Text>
            )}

            {product.nutrition.protein !== null && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Protein: {product.nutrition.protein} g / 100 g
              </Text>
            )}

            {product.nutrition.fat !== null && (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Fat: {product.nutrition.fat} g / 100 g
              </Text>
            )}

            <Text style={styles.selectText}>Tap to select this product</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  heading: {
    fontSize: 18,
    fontWeight: "700",
  },
  description: {
    fontSize: 13,
    lineHeight: 20,
  },
  searchRow: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  searchButton: {
    paddingHorizontal: 15,
    justifyContent: "center",
    borderRadius: 9,
  },
  searchButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  error: {
    color: "#DC2626",
    fontSize: 13,
  },
  productCard: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  productImage: {
    width: 85,
    height: 105,
  },
  imageFallback: {
    width: 85,
    height: 105,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  productDetails: {
    flex: 1,
    gap: 5,
  },
  productName: {
    fontSize: 15,
    fontWeight: "700",
  },
  productInfo: {
    fontSize: 12,
  },
  selectText: {
    color: "#16A34A",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
});

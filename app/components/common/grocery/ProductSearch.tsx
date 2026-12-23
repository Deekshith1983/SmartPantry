import React, { useState } from "react";

import {
  ActivityIndicator,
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
    const query = searchTerm.trim();

    if (query.length < 2) {
      setError("Enter at least two characters.");
      return;
    }

    try {
      setIsLoading(true);
      setError("");
      setHasSearched(true);
      setProducts([]);

      const results = await searchFoodProducts(query);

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

  function handleSelectProduct(product: GroceryProduct) {
    onSelect(product);

    setProducts([]);
    setSearchTerm("");
    setError("");
    setHasSearched(false);
  }

  return (
    <View style={styles.container}>
      <Text style={[styles.heading, { color: colors.text }]}>
        Find a Product
      </Text>

      <Text style={[styles.description, { color: colors.muted }]}>
        Search for a grocery product to automatically fill in its details.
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
          editable={!isLoading}
        />

        <Pressable
          style={[
            styles.searchButton,
            { backgroundColor: colors.primary },
            isLoading && styles.disabledButton,
          ]}
          onPress={handleSearch}
          disabled={isLoading}
          accessibilityRole="button"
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
        <View
          key={product.code}
          style={[
            styles.productCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.productDetails}>
            <Text style={[styles.productName, { color: colors.text }]}>
              {product.name}
            </Text>

            <Text style={[styles.productInfo, { color: colors.muted }]}>
              Category: {product.category}
            </Text>

            {product.netWeight && product.netWeightUnit ? (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Net weight per pack: {product.netWeight} {product.netWeightUnit} ·{" "}
                {product.packageUnit}
              </Text>
            ) : (
              <Text style={[styles.productInfo, { color: colors.muted }]}>
                Counted per {product.packageUnit}. Net weight unavailable.
              </Text>
            )}

            <Pressable
              style={[styles.selectButton, { backgroundColor: colors.primary }]}
              onPress={() => handleSelectProduct(product)}
              accessibilityRole="button"
            >
              <Text style={styles.selectButtonText}>Select product</Text>
            </Pressable>
          </View>
        </View>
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

  disabledButton: {
    opacity: 0.6,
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
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },

  productDetails: {
    flex: 1,
    gap: 7,
  },

  productName: {
    fontSize: 15,
    fontWeight: "700",
  },

  productInfo: {
    fontSize: 12,
    lineHeight: 18,
  },

  selectButton: {
    alignSelf: "flex-start",
    borderRadius: 8,
    marginTop: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },

  selectButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});

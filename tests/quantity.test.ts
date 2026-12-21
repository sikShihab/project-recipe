import { describe, expect, it } from "vitest";
import { parseIngredientLine, parseQuantityAndUnit, scaleIngredientQuantity } from "../lib/recipes/quantity";

describe("recipe quantities", () => {
  it("parses whole, decimal, and fractional amounts", () => {
    expect(parseQuantityAndUnit("1 1/2 cups")).toEqual({ quantity: 1.5, unit: "cups" });
    expect(parseQuantityAndUnit("0.75 kg")).toEqual({ quantity: 0.75, unit: "kg" });
    expect(parseIngredientLine("2 tbsp olive oil")).toMatchObject({
      name: "olive oil",
      quantity: 2,
      unit: "tbsp",
      ambiguous: false,
    });
  });

  it("keeps ambiguous quantities unchanged and scales only known numeric values", () => {
    expect(scaleIngredientQuantity(2, 4, 8)).toBe(4);
    expect(scaleIngredientQuantity(2, 4, 8, true)).toBeNull();
    expect(scaleIngredientQuantity(null, 4, 8)).toBeNull();
    expect(scaleIngredientQuantity(2, null, 8)).toBeNull();
  });
});

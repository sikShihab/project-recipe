export function scaleIngredientQuantity(
  quantity: number | null,
  currentServings: number | null,
  targetServings: number,
  ambiguous = false,
) {
  if (quantity == null || ambiguous || currentServings == null || currentServings <= 0 || targetServings <= 0) {
    return null;
  }
  const scaled = quantity * (targetServings / currentServings);
  return Number.isFinite(scaled) ? Number(scaled.toFixed(2)) : null;
}

export function parseQuantityAndUnit(value: string): { quantity: number | null; unit: string | null } {
  const match = value.trim().match(/^(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)(?:\s+|$)(.*)$/);
  if (!match) return { quantity: null, unit: null };
  const amount = match[1].includes(" ")
    ? (() => {
      const [whole, fraction] = match[1].split(/\s+/);
      const [numerator, denominator] = fraction.split("/");
      return Number(whole) + Number(numerator) / Number(denominator);
    })()
    : match[1].includes("/")
      ? Number(match[1].split("/")[0]) / Number(match[1].split("/")[1])
      : Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return { quantity: null, unit: null };
  return { quantity: amount, unit: match[2].trim() || null };
}

const knownUnits = new Set([
  "tsp", "teaspoon", "teaspoons", "tbsp", "tablespoon", "tablespoons", "cup", "cups",
  "g", "gram", "grams", "kg", "kilogram", "ml", "milliliter", "milliliters", "l",
  "liter", "liters", "oz", "ounce", "ounces", "lb", "lbs", "pound", "pounds",
  "pinch", "pinches", "clove", "cloves", "can", "cans", "package", "packages",
  "packet", "packets", "slice", "slices", "sprig", "sprigs", "stick", "sticks",
]);

export function parseIngredientLine(value: string) {
  const raw = value.trim();
  const match = raw.match(/^(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)(?:\s+|$)(.*)$/);
  if (!match || !match[2].trim()) {
    return { name: raw, quantity: null, unit: null, ambiguous: true, originalText: raw };
  }
  const remainder = match[2].trim();
  const parts = remainder.split(/\s+/);
  const first = parts[0].toLowerCase().replace(/[.,]$/, "");
  const unit = knownUnits.has(first) ? parts.shift()!.replace(/[.,]$/, "") : null;
  const name = parts.join(" ").replace(/^of\s+/i, "").trim();
  if (!name) return { name: raw, quantity: null, unit: null, ambiguous: true, originalText: raw };
  const parsed = parseQuantityAndUnit(match[1]);
  return {
    name,
    quantity: parsed.quantity,
    unit,
    ambiguous: false,
    originalText: raw,
  };
}

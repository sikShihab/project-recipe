export function resolveRecipeImportStatus(
  currentStatus: string,
  ingredientCount: number,
  instructionCount: number,
) {
  if (currentStatus === "partially_completed" && ingredientCount > 0 && instructionCount > 0) {
    return "completed";
  }
  return currentStatus;
}

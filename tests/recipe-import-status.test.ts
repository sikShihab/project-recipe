import { describe, expect, it } from "vitest";
import { resolveRecipeImportStatus } from "@/lib/recipes/import-status";

describe("resolveRecipeImportStatus", () => {
  it("marks a partial import complete after both ingredients and instructions are added", () => {
    expect(resolveRecipeImportStatus("partially_completed", 2, 3)).toBe("completed");
  });

  it("keeps a partial import incomplete while either required section is empty", () => {
    expect(resolveRecipeImportStatus("partially_completed", 2, 0)).toBe("partially_completed");
    expect(resolveRecipeImportStatus("partially_completed", 0, 3)).toBe("partially_completed");
  });

  it("does not change manually created or already completed recipe statuses", () => {
    expect(resolveRecipeImportStatus("not_imported", 2, 3)).toBe("not_imported");
    expect(resolveRecipeImportStatus("completed", 0, 0)).toBe("completed");
  });
});

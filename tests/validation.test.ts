import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "../lib/utils";
import { readJsonBody, sameOriginError } from "../lib/api-body";
import { AiCandidateSchema, RecipeDraftSchema, RecipeInputSchema } from "../lib/recipes/schema";

describe("authentication redirect validation", () => {
  it("allows local application paths but rejects external redirects", () => {
    expect(safeRedirectPath("/cookbook")).toBe("/cookbook");
    expect(safeRedirectPath("//attacker.example")).toBe("/dashboard");
    expect(safeRedirectPath("https://attacker.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\\attacker.example")).toBe("/dashboard");
  });
});

describe("bounded request parsing", () => {
  it("accepts valid JSON and rejects oversized bodies", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Soup" }),
    });
    await expect(readJsonBody(request, 128)).resolves.toEqual({ title: "Soup" });

    const oversized = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "12345",
    });
    await expect(readJsonBody(oversized, 4)).rejects.toMatchObject({ status: 413 });

    await expect(readJsonBody(new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: '{"title":"Soup"}',
    }))).rejects.toMatchObject({ status: 415 });
  });
});

describe("API origin validation", () => {
  it("rejects foreign origins and cross-site browser requests", () => {
    expect(sameOriginError(new Request("https://app.example/api", {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    }))?.status).toBe(403);
    expect(sameOriginError(new Request("https://app.example/api", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    }))?.status).toBe(403);
    expect(sameOriginError(new Request("https://app.example/api", {
      method: "POST",
      headers: { origin: "https://app.example", "sec-fetch-site": "same-origin" },
    }))).toBeNull();
  });
});

describe("extraction schemas", () => {
  it("keeps unavailable recipe fields null instead of filling them", () => {
    expect(RecipeDraftSchema.parse({})).toMatchObject({
      title: null,
      ingredients: [],
      instructions: [],
      prepTimeMinutes: null,
      servings: null,
    });
  });

  it("allows the documented maximum pasted text to remain in private notes", () => {
    expect(RecipeInputSchema.safeParse({ notes: "n".repeat(20_000) }).success).toBe(true);
    expect(RecipeInputSchema.safeParse({ notes: "n".repeat(20_001) }).success).toBe(false);
  });

  it("rejects malformed candidate fields and unknown output properties", () => {
    const invalidCandidate = {
      title: { value: null, quote: null, uncertain: false },
      description: { value: null, quote: null, uncertain: false },
      ingredients: [],
      instructions: [],
      prepTimeMinutes: { value: null, quote: null, uncertain: false },
      cookTimeMinutes: { value: null, quote: null, uncertain: false },
      totalTimeMinutes: { value: null, quote: null, uncertain: false },
      servings: { value: null, quote: null, uncertain: false },
      cuisine: { value: null, quote: null, uncertain: false },
      categories: [],
      dietaryLabels: [],
      extra: "unexpected",
    };
    expect(AiCandidateSchema.safeParse(invalidCandidate).success).toBe(false);
  });
});

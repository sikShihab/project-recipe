import { describe, expect, it, vi } from "vitest";
import { ImportError, isPublicAddress, validateImportUrl, validateRedirectTarget } from "../lib/importing/safe-fetch";
import { createRobotsPolicyChecker, parseRecipeJsonLd, robotsDisallows } from "../lib/importing/extract";
import { extractWithAi } from "../lib/importing/provider";

describe("import URL safety", () => {
  it.each(["file:///etc/passwd", "http://localhost", "http://127.0.0.1", "http://10.2.3.4", "https://example.com:8443"])(
    "rejects unsafe URL %s",
    (url) => {
      expect(() => validateImportUrl(url)).toThrow(ImportError);
    },
  );

  it("allows public HTTP(S) addresses and removes fragments", () => {
    expect(validateImportUrl("https://example.com/recipe#details").toString()).toBe(
      "https://example.com/recipe",
    );
    expect(validateImportUrl("http://8.8.8.8/recipe").hostname).toBe("8.8.8.8");
  });

  it("blocks unsafe redirect destinations and HTTPS downgrades", () => {
    const source = new URL("https://example.com/recipe");
    expect(validateRedirectTarget(source, "/another-recipe").pathname).toBe("/another-recipe");
    expect(() => validateRedirectTarget(source, "http://example.net/recipe")).toThrowError(
      expect.objectContaining({ code: "unsafe_redirect" }),
    );
    expect(() => validateRedirectTarget(source, "//127.0.0.1/metadata")).toThrowError(
      expect.objectContaining({ code: "unsafe_redirect" }),
    );
  });

  it("rejects special-use IP address ranges", () => {
    expect(isPublicAddress("169.254.169.254")).toBe(false);
    expect(isPublicAddress("::1")).toBe(false);
    expect(isPublicAddress("168.63.129.16")).toBe(false);
    expect(isPublicAddress("1.1.1.1")).toBe(true);
  });
});

describe("structured recipe extraction", () => {
  it("extracts a recipe from JSON-LD graphs without inventing missing fields", () => {
    const result = parseRecipeJsonLd([
      "not JSON",
      JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Recipe",
            name: "Tomato soup",
            recipeIngredient: ["2 cups tomatoes", "salt to taste"],
            recipeInstructions: [{ "@type": "HowToStep", text: "Simmer the tomatoes." }],
            cookTime: "PT25M",
          },
        ],
      }),
    ]);

    expect(result.draft?.title).toBe("Tomato soup");
    expect(result.draft?.cookTimeMinutes).toBe(25);
    expect(result.draft?.prepTimeMinutes).toBeNull();
    expect(result.draft?.ingredients).toHaveLength(2);
    expect(result.draft?.ingredients[1]).toMatchObject({
      quantity: null,
      ambiguous: true,
      originalText: "salt to taste",
    });

    expect(result.draft?.instructions[0].text).toBe("Simmer the tomatoes.");
  });

  it("returns an empty result for malformed or non-recipe JSON-LD", () => {
    expect(parseRecipeJsonLd(["{", '{"@type":"Article","name":"Not a recipe"}'])).toEqual({
      draft: null,
      fields: [],
    });
  });

  it("honors wildcard and path-specific robots exclusions", () => {
    const url = new URL("https://example.com/private/recipe");
    expect(robotsDisallows("User-agent: *\nDisallow: /private", url)).toBe(true);
    expect(robotsDisallows("User-agent: *\nDisallow: /account", url)).toBe(false);
  });

  it("checks robots policy independently for redirected hosts and paths", async () => {
    const fetched: string[] = [];
    const checkRobots = createRobotsPolicyChecker(async (input) => {
      fetched.push(input);
      const host = new URL(input).hostname;
      return {
        finalUrl: input,
        html: host === "redirected.example" ? "User-agent: *\nDisallow: /" : "User-agent: *\nDisallow: /private",
        contentType: "text/plain",
        statusCode: 200,
      };
    });

    await expect(checkRobots(new URL("https://source.example/recipe"))).resolves.toBeUndefined();
    await expect(checkRobots(new URL("https://source.example/private"))).rejects.toMatchObject({
      code: "source_restricted",
    });
    await expect(checkRobots(new URL("https://redirected.example/recipe"))).rejects.toMatchObject({
      code: "source_restricted",
    });
    expect(fetched).toEqual([
      "https://source.example/robots.txt",
      "https://redirected.example/robots.txt",
    ]);
  });
});

describe("AI provider endpoint safety", () => {
  it("does not send provider credentials to an insecure remote endpoint", async () => {
    const oldKey = process.env.AI_API_KEY;
    const oldModel = process.env.AI_MODEL;
    const oldBaseUrl = process.env.AI_BASE_URL;
    process.env.AI_API_KEY = "test-key";
    process.env.AI_MODEL = "test-model";
    process.env.AI_BASE_URL = "http://provider.example/v1";
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      await expect(extractWithAi("Recipe text", { title: null, description: null })).resolves.toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      if (oldKey === undefined) delete process.env.AI_API_KEY;
      else process.env.AI_API_KEY = oldKey;
      if (oldModel === undefined) delete process.env.AI_MODEL;
      else process.env.AI_MODEL = oldModel;
      if (oldBaseUrl === undefined) delete process.env.AI_BASE_URL;
      else process.env.AI_BASE_URL = oldBaseUrl;
    }
  });
});

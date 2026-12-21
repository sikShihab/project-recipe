import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractRecipeFromVideo, normalizeVideoRecipeCandidate } from "@/lib/importing/media/gemini-video";
import type { VideoRecipeCandidate } from "@/lib/importing/media/video-schema";

const gemini = vi.hoisted(() => ({
  upload: vi.fn(),
  get: vi.fn(),
  remove: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(function () {
    return {
    files: { upload: gemini.upload, get: gemini.get, delete: gemini.remove },
    interactions: { create: gemini.create },
    };
  }),
  FileState: { PROCESSING: "PROCESSING", ACTIVE: "ACTIVE", FAILED: "FAILED" },
}));

const validCandidate: VideoRecipeCandidate = {
  title: { value: "Skillet beans", evidence: { kind: "on_screen", excerpt: "Skillet beans", timestampSeconds: 0 } },
  description: { value: null, evidence: null },
  ingredients: [{
    name: "beans",
    quantity: 2,
    unit: "cups",
    preparation: null,
    evidence: { kind: "spoken", excerpt: "Add 2 cups of beans", timestampSeconds: 3.2 },
  }],
  instructions: [{
    text: "Stir the beans.",
    durationMinutes: 5,
    evidence: { kind: "spoken", excerpt: "Stir the beans. Simmer for 5 minutes.", timestampSeconds: 8 },
  }],
  prepTimeMinutes: { value: null, evidence: null },
  cookTimeMinutes: { value: null, evidence: null },
  totalTimeMinutes: { value: null, evidence: null },
  servings: { value: null, evidence: null },
  cuisine: { value: null, evidence: null },
  category: { value: null, evidence: null },
  dietaryLabels: [],
  tags: [],
};

const originalApiKey = process.env.AI_API_KEY;
const originalModel = process.env.AI_MODEL;

beforeEach(() => {
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "gemini-3.5-flash-lite";
  vi.clearAllMocks();
  gemini.create.mockResolvedValue({ output_text: JSON.stringify(validCandidate) });
});

afterEach(() => {
  vi.restoreAllMocks();
  if (originalApiKey === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.AI_MODEL;
  else process.env.AI_MODEL = originalModel;
});

describe("video recipe evidence normalization", () => {
  it("keeps supported amounts and timestamps", () => {
    const result = normalizeVideoRecipeCandidate(validCandidate);

    expect(result.draft.ingredients[0]).toMatchObject({ name: "beans", quantity: 2, unit: "cups" });
    expect(result.draft.instructions[0]).toMatchObject({ text: "Stir the beans.", durationMinutes: 5 });
    expect(result.evidence.fields).toContainEqual(expect.objectContaining({
      field: "ingredients.0",
      sourceKind: "spoken",
      timestampSeconds: 3.2,
    }));
  });

  it("recognizes common spoken number words in evidence", () => {
    const spoken = structuredClone(validCandidate);
    spoken.ingredients[0].evidence.excerpt = "Add two cups of beans";
    spoken.instructions[0].evidence.excerpt = "Stir the beans. Simmer for five minutes.";

    const result = normalizeVideoRecipeCandidate(spoken);

    expect(result.draft.ingredients[0]).toMatchObject({ quantity: 2, unit: "cups", ambiguous: false });
    expect(result.draft.instructions[0].durationMinutes).toBe(5);
  });

  it("does not accept unrelated visual claims as evidence", () => {
    const visual = structuredClone(validCandidate);
    visual.ingredients[0].evidence = {
      kind: "visual",
      excerpt: "A bowl containing chopped carrots",
      timestampSeconds: 3,
    };

    const result = normalizeVideoRecipeCandidate(visual);

    expect(result.draft.ingredients).toHaveLength(0);
  });

  it("does not keep quantities that are absent from their evidence", () => {
    const unsupported = structuredClone(validCandidate);
    unsupported.ingredients[0].evidence.excerpt = "Beans are visible in a bowl";
    unsupported.instructions[0].evidence.excerpt = "Stir the beans.";

    const result = normalizeVideoRecipeCandidate(unsupported);

    expect(result.draft.ingredients[0]).toMatchObject({ quantity: null, unit: null, ambiguous: true });
    expect(result.draft.instructions[0].durationMinutes).toBeNull();
  });
});

describe("native Gemini video input", () => {
  it("passes YouTube URLs directly to Gemini without downloading them", async () => {
    const result = await extractRecipeFromVideo({
      kind: "youtube_url",
      platform: "youtube",
      url: "https://www.youtube.com/watch?v=abc12345678",
      metadata: { title: null, description: null, creatorName: null },
    });

    expect(result.draft.title).toBe("Skillet beans");
    expect(gemini.upload).not.toHaveBeenCalled();
    expect(gemini.create.mock.calls[0][0].input[0]).toMatchObject({
      type: "video",
      uri: "https://www.youtube.com/watch?v=abc12345678",
    });
  });

  it("uploads local video bytes to Gemini and deletes the temporary file", async () => {
    gemini.upload.mockResolvedValue({ name: "files/temporary-video" });
    gemini.get.mockResolvedValue({
      name: "files/temporary-video",
      state: "ACTIVE",
      uri: "https://generativelanguage.googleapis.com/v1beta/files/temporary-video",
      mimeType: "video/mp4",
    });

    const result = await extractRecipeFromVideo({
      kind: "bytes",
      platform: "instagram",
      bytes: Buffer.from("video-bytes"),
      mimeType: "video/mp4",
      metadata: { title: null, description: null, creatorName: null },
    });

    expect(result.draft.title).toBe("Skillet beans");
    expect(gemini.upload).toHaveBeenCalledOnce();
    expect(gemini.remove).toHaveBeenCalledWith({ name: "files/temporary-video" });
  });
});
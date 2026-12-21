import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/import/video/route";

const dependencies = vi.hoisted(() => ({
  getApiUser: vi.fn(),
  extractRecipeFromVideo: vi.fn(),
  toDatabaseContent: vi.fn((value: unknown) => value),
}));

vi.mock("@/lib/api-auth", () => ({ getApiUser: dependencies.getApiUser }));
vi.mock("@/lib/importing/media/gemini-video", () => ({ extractRecipeFromVideo: dependencies.extractRecipeFromVideo }));
vi.mock("@/app/api/recipes/route", () => ({ toDatabaseContent: dependencies.toDatabaseContent }));

const ownerId = "6faaaac5-a574-4ccb-8497-6448bf5db733";
const storagePath = `${ownerId}/a4aaaac5-a574-4ccb-8497-6448bf5db734.mp4`;
const mp4Bytes = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);
const originalVideoMaxBytes = process.env.RECIPE_VIDEO_MAX_BYTES;

function makeSupabase(bytes = mp4Bytes) {
  const uploadedFile = new Blob([bytes], { type: "video/mp4" });
  const storageBucket = {
    download: vi.fn().mockResolvedValue({ data: uploadedFile, error: null }),
    remove: vi.fn().mockResolvedValue({ error: null }),
  };
  const jobs = {
    select: vi.fn(() => ({ eq: vi.fn(() => ({ gte: vi.fn().mockResolvedValue({ count: 0, error: null }) })) })),
    insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn().mockResolvedValue({ data: { id: "job-id" }, error: null }) })) })),
    update: vi.fn(() => ({ eq: vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) })) })),
  };
  const sourceMetadata = { insert: vi.fn().mockResolvedValue({ error: null }) };
  const supabase = {
    from: vi.fn((table: string) => table === "recipe_import_jobs" ? jobs : sourceMetadata),
    rpc: vi.fn().mockResolvedValue({ data: "recipe-id", error: null }),
    storage: { from: vi.fn(() => storageBucket) },
  };
  return { supabase, storageBucket, sourceMetadata };
}

const videoResult = {
  draft: {
    title: "Beans",
    description: null,
    ingredients: [{ name: "beans", quantity: null, unit: null, preparation: null, originalText: "beans", ambiguous: true }],
    instructions: [{ text: "Stir the beans.", durationMinutes: null, originalText: "Stir the beans." }],
    prepTimeMinutes: null,
    cookTimeMinutes: null,
    totalTimeMinutes: null,
    servings: null,
    cuisine: null,
    category: null,
    dietaryLabels: [],
    tags: [],
  },
  evidence: { fields: [{ field: "ingredients.0", value: "beans", sourceExcerpt: "beans", sourceKind: "spoken", timestampSeconds: 2 }] },
  status: "completed" as const,
};

beforeEach(() => {
  process.env.RECIPE_VIDEO_MAX_BYTES = String(5 * 1024 * 1024);
  vi.clearAllMocks();
  dependencies.extractRecipeFromVideo.mockResolvedValue(videoResult);
});

afterEach(() => {
  vi.restoreAllMocks();
  if (originalVideoMaxBytes === undefined) delete process.env.RECIPE_VIDEO_MAX_BYTES;
  else process.env.RECIPE_VIDEO_MAX_BYTES = originalVideoMaxBytes;
});

describe("video upload processing route", () => {
  it("processes an owner upload and removes the private temporary object", async () => {
    const { supabase, storageBucket, sourceMetadata } = makeSupabase();
    dependencies.getApiUser.mockResolvedValue({ supabase: supabase as never, user: { id: ownerId } });

    const response = await POST(new Request("http://localhost/api/import/video", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath }),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ recipeId: "recipe-id", status: "completed" });
    expect(supabase.rpc).toHaveBeenCalledOnce();
    expect(sourceMetadata.insert).toHaveBeenCalledWith(expect.objectContaining({ source_url: null, source_platform: "upload" }));
    expect(storageBucket.remove).toHaveBeenCalledWith([storagePath]);
  });

  it("rejects storage paths outside the authenticated user's folder", async () => {
    const { supabase, storageBucket } = makeSupabase();
    dependencies.getApiUser.mockResolvedValue({ supabase: supabase as never, user: { id: ownerId } });

    const response = await POST(new Request("http://localhost/api/import/video", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath: `another-user/${storagePath.split("/")[1]}` }),
    }));

    expect(response.status).toBe(422);
    expect(supabase.storage.from).not.toHaveBeenCalled();
    expect(dependencies.extractRecipeFromVideo).not.toHaveBeenCalled();
    expect(storageBucket.remove).not.toHaveBeenCalled();
  });

  it("rejects malformed UUID filenames even inside the owner's folder", async () => {
    const { supabase, storageBucket } = makeSupabase();
    dependencies.getApiUser.mockResolvedValue({ supabase: supabase as never, user: { id: ownerId } });

    const response = await POST(new Request("http://localhost/api/import/video", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath: `${ownerId}/------------------------------------.mp4` }),
    }));

    expect(response.status).toBe(422);
    expect(supabase.storage.from).not.toHaveBeenCalled();
    expect(dependencies.extractRecipeFromVideo).not.toHaveBeenCalled();
    expect(storageBucket.remove).not.toHaveBeenCalled();
  });

  it("rejects a spoofed video MIME type when the file signature is invalid", async () => {
    const { supabase, storageBucket } = makeSupabase(Buffer.from("<html>not video</html>"));
    dependencies.getApiUser.mockResolvedValue({ supabase: supabase as never, user: { id: ownerId } });

    const response = await POST(new Request("http://localhost/api/import/video", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath }),
    }));

    expect(response.status).toBe(422);
    expect(dependencies.extractRecipeFromVideo).not.toHaveBeenCalled();
    expect(storageBucket.remove).toHaveBeenCalledWith([storagePath]);
  });
});
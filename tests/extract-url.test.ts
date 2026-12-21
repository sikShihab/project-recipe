import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPublicPage } from "@/lib/importing/safe-fetch";
import { extractWithAi } from "@/lib/importing/provider";
import { acquireVideoFromUrl } from "@/lib/importing/media/adapters";
import { extractRecipeFromUrl } from "@/lib/importing/extract";

vi.mock("@/lib/importing/safe-fetch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/importing/safe-fetch")>();
  return { ...actual, fetchPublicPage: vi.fn() };
});

vi.mock("@/lib/importing/provider", () => ({ extractWithAi: vi.fn() }));
vi.mock("@/lib/importing/media/adapters", () => ({ acquireVideoFromUrl: vi.fn() }));

const fetchedPage = vi.mocked(fetchPublicPage);
const aiExtractor = vi.mocked(extractWithAi);
const videoAcquirer = vi.mocked(acquireVideoFromUrl);

beforeEach(() => {
  vi.clearAllMocks();
  fetchedPage.mockResolvedValue({
    finalUrl: "https://recipe.example/post",
    html: "<html><body>Page without recipe data</body></html>",
    contentType: "text/html",
    statusCode: 200,
  });
  aiExtractor.mockResolvedValue(null);
  videoAcquirer.mockReset();
});

describe("URL recipe extraction", () => {
  it("rejects an empty extraction instead of allowing an empty recipe to be saved", async () => {
    await expect(extractRecipeFromUrl("https://recipe.example/post")).rejects.toMatchObject({
      code: "no_recipe_found",
      message: expect.stringContaining("manually"),
    });
  });

  it("preserves a partial extraction without inventing missing recipe fields", async () => {
    fetchedPage.mockResolvedValue({
      finalUrl: "https://recipe.example/post",
      html: "<html><head><title>Vegetable soup</title></head><body></body></html>",
      contentType: "text/html",
      statusCode: 200,
    });

    const result = await extractRecipeFromUrl("https://recipe.example/post");

    expect(result.draft.title).toBe("Vegetable soup");
    expect(result.draft.ingredients).toEqual([]);
    expect(result.draft.instructions).toEqual([]);
  });

  it("does not treat social metadata as video analysis and asks for an upload", async () => {
    videoAcquirer.mockResolvedValue({
      status: "metadata_only",
      platform: "instagram",
      metadata: { title: "Recipe caption", description: "Caption text", creatorName: "Creator" },
    });

    await expect(extractRecipeFromUrl("https://www.instagram.com/reel/AbCdEf123/" )).rejects.toMatchObject({
      code: "video_upload_required",
      message: "We found your video, but this platform doesn't allow us to access its video file directly. Upload the video to extract the recipe.",
    });
    expect(fetchedPage).not.toHaveBeenCalled();
    expect(aiExtractor).not.toHaveBeenCalled();
  });
});
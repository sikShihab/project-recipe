import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireVideoFromUrl } from "@/lib/importing/media/adapters";
import { fetchPublicMedia } from "@/lib/importing/safe-fetch";

vi.mock("@/lib/importing/safe-fetch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/importing/safe-fetch")>();
  return { ...actual, fetchPublicMedia: vi.fn() };
});

const mediaFetch = vi.mocked(fetchPublicMedia);
const originalMetaToken = process.env.META_GRAPH_ACCESS_TOKEN;
const originalInstagramId = process.env.META_IG_PROFESSIONAL_ID;
const mp4Bytes = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);

beforeEach(() => {
  delete process.env.META_GRAPH_ACCESS_TOKEN;
  delete process.env.META_IG_PROFESSIONAL_ID;
  vi.stubGlobal("fetch", vi.fn());
  mediaFetch.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalMetaToken === undefined) delete process.env.META_GRAPH_ACCESS_TOKEN;
  else process.env.META_GRAPH_ACCESS_TOKEN = originalMetaToken;
  if (originalInstagramId === undefined) delete process.env.META_IG_PROFESSIONAL_ID;
  else process.env.META_IG_PROFESSIONAL_ID = originalInstagramId;
});

describe("platform video acquisition", () => {
  it("passes supported public YouTube URLs to Gemini without scraping", async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    const result = await acquireVideoFromUrl("https://www.youtube.com/shorts/abc12345678", { maxBytes: 1024 });

    expect(result).toMatchObject({ status: "video_available", source: { kind: "youtube_url", platform: "youtube" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats TikTok oEmbed as metadata only and requires an upload", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify({
      title: "Recipe clip",
      author_name: "Creator",
      html: "<iframe></iframe>",
    }), { status: 200, headers: { "content-type": "application/json" } }));

    const result = await acquireVideoFromUrl("https://www.tiktok.com/@creator/video/1234567890123456789", { maxBytes: 1024 });

    expect(result).toMatchObject({
      status: "metadata_only",
      platform: "tiktok",
      metadata: { title: "Recipe clip", creatorName: "Creator" },
    });
    expect(mediaFetch).not.toHaveBeenCalled();
  });

  it("requires authorization rather than scraping Instagram or Facebook", async () => {
    await expect(acquireVideoFromUrl("https://www.instagram.com/reel/AbCdEf123/", { maxBytes: 1024 }))
      .resolves.toMatchObject({ status: "user_authorization_required", platform: "instagram" });
    await expect(acquireVideoFromUrl("https://www.facebook.com/reel/123456789012345/", { maxBytes: 1024 }))
      .resolves.toMatchObject({ status: "user_authorization_required", platform: "facebook" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("retrieves permitted Facebook video bytes only through the configured Meta Graph token", async () => {
    process.env.META_GRAPH_ACCESS_TOKEN = "test-access-token";
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify({
      source: "https://video.xx.fbcdn.net/video.mp4",
      title: "Recipe clip",
      description: "A public recipe video",
    }), { status: 200, headers: { "content-type": "application/json" } }));
    mediaFetch.mockResolvedValue({
      finalUrl: "https://video.xx.fbcdn.net/video.mp4",
      body: mp4Bytes,
      contentType: "video/mp4",
    });

    const result = await acquireVideoFromUrl("https://www.facebook.com/watch/?v=123456789012345", { maxBytes: 1024 });

    expect(result).toMatchObject({ status: "video_available", source: { kind: "bytes", mimeType: "video/mp4" } });
    expect(mediaFetch).toHaveBeenCalledWith("https://video.xx.fbcdn.net/video.mp4", { maxBytes: 1024 });
  });

  it("does not misclassify ordinary websites as video platforms", async () => {
    await expect(acquireVideoFromUrl("https://recipes.example/soup", { maxBytes: 1024 })).resolves.toMatchObject({
      status: "unsupported_or_inaccessible",
      platform: "website",
    });
  });
});
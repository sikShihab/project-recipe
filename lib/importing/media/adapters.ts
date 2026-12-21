import { detectSourcePlatform } from "@/lib/importing/platforms";
import { fetchPublicMedia, validateImportUrl } from "@/lib/importing/safe-fetch";
import type { MediaAcquisitionAdapter, MediaAcquisitionOptions, MediaAcquisitionResult, VideoMetadata, VideoPlatform } from "@/lib/importing/media/contracts";
import { detectVideoMimeType } from "@/lib/importing/media/validation";

const META_API = "https://graph.facebook.com/v27.0";
const MAX_API_RESPONSE_BYTES = 128 * 1024;
const noMetadata: VideoMetadata = { title: null, description: null, creatorName: null };

type JsonRecord = Record<string, unknown>;

async function readJsonResponse(response: Response): Promise<JsonRecord | null> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (!response.ok || declaredLength > MAX_API_RESPONSE_BYTES || !response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_API_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    const payload: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload as JsonRecord : null;
  } catch {
    return null;
  }
}

async function getJson(url: URL, accessToken?: string): Promise<JsonRecord | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      redirect: "error",
      signal: controller.signal,
    });
    return await readJsonResponse(response);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function metadataFrom(record?: JsonRecord | null, descriptionField = "description"): VideoMetadata {
  const text = (value: unknown, limit: number) => typeof value === "string" && value.trim()
    ? value.trim().slice(0, limit)
    : null;
  return {
    title: text(record?.title, 200),
    description: text(record?.[descriptionField], 4000),
    creatorName: text(record?.author_name ?? record?.username, 200),
  };
}

function normalizePermalink(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return "";
  }
}

function youtubeVideoUrl(url: URL) {
  if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
  if (url.pathname === "/watch") return url.searchParams.get("v");
  return url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,})/)?.[1] ?? null;
}

function facebookVideoId(url: URL) {
  const queryId = url.searchParams.get("v") ?? url.searchParams.get("story_fbid");
  if (queryId && /^\d{6,}$/.test(queryId)) return queryId;
  return url.pathname.match(/\/(?:videos|reel|reels|share\/v)\/(\d{6,})(?:\/|$)/)?.[1] ?? null;
}

async function metaOembed(platform: "instagram" | "facebook", inputUrl: string, token: string) {
  const endpoint = new URL(`${META_API}/${platform === "instagram" ? "instagram_oembed" : "oembed_video"}`);
  endpoint.searchParams.set("url", inputUrl);
  return getJson(endpoint, token);
}

async function downloadMetaVideo(
  platform: Exclude<VideoPlatform, "youtube" | "tiktok">,
  mediaUrl: unknown,
  metadata: VideoMetadata,
  options: MediaAcquisitionOptions,
): Promise<MediaAcquisitionResult> {
  if (typeof mediaUrl !== "string") return { status: "video_upload_required", platform, metadata };
  let parsed: URL;
  try {
    parsed = validateImportUrl(mediaUrl);
  } catch {
    return { status: "video_upload_required", platform, metadata };
  }
  const allowedMediaHost = parsed.hostname === "fbcdn.net" || parsed.hostname.endsWith(".fbcdn.net") ||
    parsed.hostname === "cdninstagram.com" || parsed.hostname.endsWith(".cdninstagram.com");
  if (!allowedMediaHost || parsed.protocol !== "https:") {
    return { status: "video_upload_required", platform, metadata };
  }
  try {
    const file = await fetchPublicMedia(parsed.toString(), { maxBytes: options.maxBytes });
    const mimeType = detectVideoMimeType(file.body, file.contentType);
    if (!mimeType) return { status: "video_upload_required", platform, metadata };
    return {
      status: "video_available",
      source: { kind: "bytes", platform, bytes: file.body, mimeType, metadata },
    };
  } catch {
    return { status: "video_upload_required", platform, metadata };
  }
}

const youtubeAdapter: MediaAcquisitionAdapter = {
  platform: "youtube",
  async acquire(url) {
    if (!youtubeVideoUrl(url)) return { status: "unsupported_or_inaccessible", platform: "youtube", metadata: noMetadata };
    return {
      status: "video_available",
      source: { kind: "youtube_url", platform: "youtube", url: url.toString(), metadata: noMetadata },
    };
  },
};

const instagramAdapter: MediaAcquisitionAdapter = {
  platform: "instagram",
  async acquire(url, options) {
    const accessToken = process.env.META_GRAPH_ACCESS_TOKEN;
    const igUserId = process.env.META_IG_PROFESSIONAL_ID;
    if (!accessToken) return { status: "user_authorization_required", platform: "instagram", metadata: noMetadata };

    const oembed = await metaOembed("instagram", url.toString(), accessToken);
    const metadata = metadataFrom(oembed);
    if (!igUserId) return { status: "user_authorization_required", platform: "instagram", metadata };
    let authorUsername: string | null = null;
    if (typeof oembed?.author_url === "string") {
      try {
        authorUsername = new URL(oembed.author_url).pathname.split("/").filter(Boolean)[0] ?? null;
      } catch {
        authorUsername = null;
      }
    }
    const firstPathSegment = url.pathname.split("/").filter(Boolean)[0];
    const username = authorUsername ?? (firstPathSegment && !["p", "reel", "reels", "stories", "tv", "share"].includes(firstPathSegment)
      ? firstPathSegment
      : null);
    if (!username || !/^[a-zA-Z0-9._]{1,30}$/.test(username)) {
      return { status: "metadata_only", platform: "instagram", metadata };
    }

    const endpoint = new URL(`${META_API}/${encodeURIComponent(igUserId)}`);
    endpoint.searchParams.set(
      "fields",
      `business_discovery.username(${username}){media.limit(50){media_type,media_url,permalink,caption}}`,
    );
    const response = await getJson(endpoint, accessToken);
    const discovery = response?.business_discovery as JsonRecord | undefined;
    const media = discovery?.media as JsonRecord | undefined;
    const items = Array.isArray(media?.data) ? media.data as JsonRecord[] : [];
    const match = items.find((item) => typeof item.permalink === "string" &&
      normalizePermalink(item.permalink) === normalizePermalink(url.toString()));
    if (!match) return { status: "metadata_only", platform: "instagram", metadata };
    const resultMetadata = { ...metadata, description: metadata.description ?? (typeof match.caption === "string" ? match.caption.slice(0, 4000) : null) };
    return downloadMetaVideo("instagram", match.media_url, resultMetadata, options);
  },
};

const facebookAdapter: MediaAcquisitionAdapter = {
  platform: "facebook",
  async acquire(url, options) {
    const accessToken = process.env.META_GRAPH_ACCESS_TOKEN;
    if (!accessToken) return { status: "user_authorization_required", platform: "facebook", metadata: noMetadata };
    const videoId = facebookVideoId(url);
    if (!videoId) {
      const oembed = await metaOembed("facebook", url.toString(), accessToken);
      return oembed
        ? { status: "metadata_only", platform: "facebook", metadata: metadataFrom(oembed) }
        : { status: "unsupported_or_inaccessible", platform: "facebook", metadata: noMetadata };
    }

    const endpoint = new URL(`${META_API}/${encodeURIComponent(videoId)}`);
    endpoint.searchParams.set("fields", "source,title,description,permalink_url");
    const response = await getJson(endpoint, accessToken);
    const metadata = metadataFrom(response);
    if (!response) return { status: "video_upload_required", platform: "facebook", metadata };
    return downloadMetaVideo("facebook", response.source, metadata, options);
  },
};

const tiktokAdapter: MediaAcquisitionAdapter = {
  platform: "tiktok",
  async acquire(url) {
    const endpoint = new URL("https://www.tiktok.com/oembed");
    endpoint.searchParams.set("url", url.toString());
    const oembed = await getJson(endpoint);
    return oembed
      ? { status: "metadata_only", platform: "tiktok", metadata: metadataFrom(oembed) }
      : { status: "unsupported_or_inaccessible", platform: "tiktok", metadata: noMetadata };
  },
};

const adapters: Record<VideoPlatform, MediaAcquisitionAdapter> = {
  instagram: instagramAdapter,
  facebook: facebookAdapter,
  tiktok: tiktokAdapter,
  youtube: youtubeAdapter,
};

export async function acquireVideoFromUrl(
  input: string,
  options: MediaAcquisitionOptions,
): Promise<MediaAcquisitionResult> {
  let url: URL;
  try {
    url = validateImportUrl(input);
  } catch {
    return { status: "unsupported_or_inaccessible", platform: "website", metadata: noMetadata };
  }
  const platform = detectSourcePlatform(url.hostname);
  if (platform === "website" || platform === "upload") {
    return { status: "unsupported_or_inaccessible", platform: "website", metadata: noMetadata };
  }
  return adapters[platform].acquire(url, options);
}
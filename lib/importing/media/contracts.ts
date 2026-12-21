export type VideoPlatform = "instagram" | "facebook" | "tiktok" | "youtube";
export type MediaAcquisitionPlatform = VideoPlatform | "website";
export type VideoSourcePlatform = VideoPlatform | "upload";

export type VideoMetadata = {
  title: string | null;
  description: string | null;
  creatorName: string | null;
};

export type VideoSource =
  | { kind: "youtube_url"; platform: "youtube"; url: string; metadata: VideoMetadata }
  | { kind: "bytes"; platform: VideoSourcePlatform; bytes: Buffer; mimeType: string; metadata: VideoMetadata };

export type MediaAcquisitionResult =
  | { status: "video_available"; source: VideoSource }
  | { status: "metadata_only"; platform: MediaAcquisitionPlatform; metadata: VideoMetadata }
  | { status: "user_authorization_required"; platform: MediaAcquisitionPlatform; metadata: VideoMetadata }
  | { status: "video_upload_required"; platform: MediaAcquisitionPlatform; metadata: VideoMetadata }
  | { status: "unsupported_or_inaccessible"; platform: MediaAcquisitionPlatform; metadata: VideoMetadata };

export type MediaAcquisitionOptions = { maxBytes: number };

export type MediaAcquisitionAdapter = {
  platform: VideoPlatform;
  acquire(url: URL, options: MediaAcquisitionOptions): Promise<MediaAcquisitionResult>;
};
export type SourcePlatform = "website" | "instagram" | "facebook" | "youtube" | "tiktok" | "upload";
export type SourceAdapter = {
  platform: SourcePlatform;
  supportsPublicPageFetch: true;
  accessNote: string | null;
};

const platformHosts: Record<Exclude<SourcePlatform, "website" | "upload">, string[]> = {
  instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.watch"],
  youtube: ["youtube.com", "youtu.be"],
  tiktok: ["tiktok.com"],
};

export function detectSourcePlatform(hostname: string): SourcePlatform {
  const normalized = hostname.toLowerCase();
  for (const [platform, hosts] of Object.entries(platformHosts)) {
    if (hosts.some((host) => normalized === host || normalized.endsWith(`.${host}`))) {
      return platform as Exclude<SourcePlatform, "website" | "upload">;
    }
  }
  return "website";
}

export function platformAccessNote(platform: SourcePlatform) {
  if (platform === "website" || platform === "upload") return null;
  return `${platform[0].toUpperCase()}${platform.slice(1)} content may require authorized access. Project Recipe only imports publicly accessible content and never bypasses platform controls.`;
}

export function getSourceAdapter(hostname: string): SourceAdapter {
  const platform = detectSourcePlatform(hostname);
  return {
    platform,
    supportsPublicPageFetch: true,
    accessNote: platformAccessNote(platform),
  };
}

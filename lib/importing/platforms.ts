export type SourcePlatform = "website" | "instagram" | "facebook" | "youtube" | "tiktok";
export type SourceAdapter = {
  platform: SourcePlatform;
  supportsPublicPageFetch: true;
  accessNote: string | null;
};

const platformHosts: Record<Exclude<SourcePlatform, "website">, string[]> = {
  instagram: ["instagram.com", "www.instagram.com"],
  facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"],
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  tiktok: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com"],
};

export function detectSourcePlatform(hostname: string): SourcePlatform {
  const normalized = hostname.toLowerCase();
  for (const [platform, hosts] of Object.entries(platformHosts)) {
    if (hosts.includes(normalized)) return platform as Exclude<SourcePlatform, "website">;
  }
  return "website";
}

export function platformAccessNote(platform: SourcePlatform) {
  if (platform === "website") return null;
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

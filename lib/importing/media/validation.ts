const signatures: Record<string, (bytes: Uint8Array) => boolean> = {
  "video/mp4": (bytes) => String.fromCharCode(...bytes.slice(4, 8)) === "ftyp",
  "video/quicktime": (bytes) => String.fromCharCode(...bytes.slice(4, 8)) === "ftyp",
  "video/webm": (bytes) => bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3,
  "video/x-msvideo": (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "AVI ",
  "video/avi": (bytes) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "AVI ",
  "video/x-flv": (bytes) => String.fromCharCode(...bytes.slice(0, 3)) === "FLV",
};

export function isSupportedVideoMimeType(mimeType: string): boolean {
  return mimeType in signatures;
}

export function hasVideoSignature(bytes: Uint8Array, mimeType: string): boolean {
  return signatures[mimeType]?.(bytes) ?? false;
}

export function detectVideoMimeType(bytes: Uint8Array, declaredMimeType: string): string | null {
  if (hasVideoSignature(bytes, declaredMimeType)) return declaredMimeType;
  if (declaredMimeType !== "application/octet-stream") return null;
  return Object.entries(signatures).find(([, matches]) => matches(bytes))?.[0] ?? null;
}
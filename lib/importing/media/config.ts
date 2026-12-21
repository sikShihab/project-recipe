const DEFAULT_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const MIN_VIDEO_MAX_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_MAX_BYTES = 100 * 1024 * 1024;

export function getVideoMaxBytes() {
  const configured = process.env.RECIPE_VIDEO_MAX_BYTES?.trim();
  if (!configured || !/^\d+$/.test(configured)) return DEFAULT_VIDEO_MAX_BYTES;
  const value = Number(configured);
  return Number.isSafeInteger(value) && value >= MIN_VIDEO_MAX_BYTES && value <= MAX_VIDEO_MAX_BYTES
    ? value
    : DEFAULT_VIDEO_MAX_BYTES;
}
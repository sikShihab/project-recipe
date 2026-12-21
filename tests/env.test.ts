import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Supabase browser credentials", () => {
  it("uses the current publishable key when configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://staging.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);

    const { hasSupabaseConfig, requireSupabaseConfig } = await import("../lib/env");

    expect(hasSupabaseConfig).toBe(true);
    expect(requireSupabaseConfig()).toEqual({
      url: "https://staging.supabase.co",
      key: "sb_publishable_test",
    });
  });

  it("continues to accept the legacy anon key", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://staging.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "legacy-anon-test");

    const { hasSupabaseConfig, requireSupabaseConfig } = await import("../lib/env");

    expect(hasSupabaseConfig).toBe(true);
    expect(requireSupabaseConfig().key).toBe("legacy-anon-test");
  });

  it("prefers the publishable key if both key names are present", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://staging.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "legacy-anon-test");

    const { requireSupabaseConfig } = await import("../lib/env");

    expect(requireSupabaseConfig().key).toBe("sb_publishable_test");
  });
});

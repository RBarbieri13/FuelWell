import { afterEach, describe, expect, it, vi } from "vitest";
import { isPreviewHost } from "@/lib/preview-session";

describe("preview session boundary", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not infer preview access from a deployed hostname", () => {
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_FUELWELL_PREVIEW_MODE", "");

    expect(isPreviewHost("fuelwell-preview.vercel.app")).toBe(false);
    expect(isPreviewHost("fuelwell-candidate-123.vercel.app")).toBe(false);
    expect(isPreviewHost("app.fuelwell.com")).toBe(false);
  });

  it("allows an explicitly configured review deployment", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");

    expect(isPreviewHost("fuelwell-review.vercel.app")).toBe(true);
  });

  it("keeps local development in preview mode", () => {
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_FUELWELL_PREVIEW_MODE", "");

    expect(isPreviewHost("localhost:3000")).toBe(true);
    expect(isPreviewHost("127.0.0.1:3000")).toBe(true);
    expect(isPreviewHost("[::1]")).toBe(true);
    expect(isPreviewHost("LOCALHOST:65535")).toBe(true);
    for (const host of ["localhost.example", "127.0.0.10", "localhost:65536", "localhost:"]) {
      expect(isPreviewHost(host)).toBe(false);
    }
  });
});

describe("deployment preview settings", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps local names and public flags out of production identity decisions", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");
    vi.stubEnv("NEXT_PUBLIC_FUELWELL_PREVIEW_MODE", "true");
    expect(isPreviewHost("localhost:3000")).toBe(false);
    expect(isPreviewHost("review.example")).toBe(false);
    vi.stubEnv("VERCEL_ENV", "");
    expect(isPreviewHost("localhost:3000")).toBe(false);
  });

  it("allows a server-authorized preview deployment and exact local hosts", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");
    expect(isPreviewHost("review.example")).toBe(true);
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_FUELWELL_PREVIEW_MODE", "true");
    expect(isPreviewHost("review.example")).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("FUELWELL_PREVIEW_MODE", "true");
    expect(isPreviewHost("[::1]:3000")).toBe(true);
    expect(isPreviewHost("not-localhost.example")).toBe(false);
  });
});

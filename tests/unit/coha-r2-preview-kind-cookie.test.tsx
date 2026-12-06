// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

const cookieStore = { get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));

const { PREVIEW_KIND_COOKIE, previewKindCookieValue, previewKindFor, writePreviewKindCookie } = await import(
  "@/lib/preview-kind-cookie"
);
const { serverPreviewKind } = await import("@/lib/server-preview-kind");
const { getPreviewDay, getSampleDay } = await import("@/lib/preview-session");
const { PREVIEW_KIND_STORAGE_KEY, PreviewKindServerProvider, useIsNewPreviewUser, usePreviewKind } = await import(
  "@/lib/preview-user-kind"
);

function clearCookie() {
  document.cookie = `${PREVIEW_KIND_COOKIE}=; Path=/; Max-Age=0`;
}

afterEach(() => {
  clearCookie();
  window.localStorage.clear();
  cookieStore.get.mockReset();
});

describe("preview kind cookie: sample display in preview mode only", () => {
  it("is ignored outside preview mode, so signed-in members are unaffected", () => {
    expect(previewKindFor("authenticated", "new-user")).toBeNull();
    expect(previewKindFor("anonymous", "new-user")).toBeNull();
    expect(previewKindFor("preview", "new-user")).toBe("new-user");
    expect(previewKindFor("preview", undefined)).toBe("sample");
    expect(previewKindFor("preview", "anything-else")).toBe("sample");
  });

  it("the server reader never reads the cookie for a signed-in member", async () => {
    cookieStore.get.mockReturnValue({ value: "new-user" });
    expect(await serverPreviewKind("authenticated")).toBeNull();
    expect(cookieStore.get).not.toHaveBeenCalled();
    expect(await serverPreviewKind("preview")).toBe("new-user");
  });

  it("reads the value from a Cookie header", () => {
    expect(previewKindCookieValue(`a=1; ${PREVIEW_KIND_COOKIE}=new-user; b=2`)).toBe("new-user");
    expect(previewKindCookieValue("a=1")).toBeNull();
    expect(previewKindCookieValue(null)).toBeNull();
  });

  it("is set and cleared to match the device value", () => {
    writePreviewKindCookie("new-user");
    expect(previewKindCookieValue(document.cookie)).toBe("new-user");
    writePreviewKindCookie(null);
    expect(previewKindCookieValue(document.cookie)).toBeNull();
  });

  it("a device that was a new user before the cookie existed gets it when the kind module loads", async () => {
    window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
    vi.resetModules();
    await import("@/lib/preview-user-kind");
    expect(previewKindCookieValue(document.cookie)).toBe("new-user");
  });
});

describe("server preview day", () => {
  it("a new preview user's day carries no sample meal, target, weight or name", () => {
    const day = getPreviewDay("new-user");
    const sample = getSampleDay();
    expect(day.meals).toEqual([]);
    expect(day.targets.calories).not.toBe(sample.targets.calories);
    expect(day.user.weightKg).toBeNull();
    expect(day.user.heightCm).toBeNull();
    expect(day.user.displayName).toBe("");
    expect(day.user.allergies).toEqual([]);
    expect(JSON.stringify(day)).not.toMatch(/Greek yogurt|Chicken quinoa|Alex|2250|Shellfish/);
  });

  it("the sample user and any non-preview caller keep the sample day", () => {
    expect(getPreviewDay("sample")).toEqual(getSampleDay());
    expect(getPreviewDay(null)).toEqual(getSampleDay());
  });
});

describe("server frame preview kind", () => {
  function Probe() {
    return <span>{`${String(useIsNewPreviewUser())}/${String(usePreviewKind())}`}</span>;
  }

  it("renders the cookie's answer, so the first frame and hydration agree", () => {
    expect(renderToString(<PreviewKindServerProvider newPreviewUser><Probe /></PreviewKindServerProvider>)).toContain("true/new-user");
    expect(renderToString(<PreviewKindServerProvider newPreviewUser={false}><Probe /></PreviewKindServerProvider>)).toContain("false/null");
    expect(renderToString(<Probe />)).toContain("false/null");
  });
});

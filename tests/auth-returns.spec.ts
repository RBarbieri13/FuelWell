import { expect, test } from "@playwright/test";

// The staging suite supplies a dedicated test account and starts each case signed out.
for (const [name, destination, expected] of [
  ["app deep link", "/app/workouts?body=upper", "/app/workouts?body=upper"],
  ["unapproved route", "/privacy", "/app/dashboard"],
  ["malformed encoding", "/app/coach?topic=%", "/app/dashboard"],
]) {
  test(`password sign-in returns to the expected path for ${name}`, async ({ page }) => {
    await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
    const expectedURL = new URL(expected, page.url());
    await page.getByLabel("Email", { exact: true }).fill(process.env.FUELWELL_UI_TEST_EMAIL!);
    await page.getByLabel("Password", { exact: true }).fill(process.env.FUELWELL_UI_TEST_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(expectedURL.href);
  });

  test(`OAuth starts with an origin-bound callback for ${name}`, async ({ page }) => {
    // Capture the provider handoff in the browser before opening a provider session.
    await page.route("**/auth/v1/authorize?**", route =>
      route.fulfill({ contentType: "text/plain", body: "Authorization request captured" })
    );
    await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
    const origin = new URL(page.url()).origin;
    const authorization = page.waitForRequest("**/auth/v1/authorize?**");
    await page.getByRole("button", { name: "Continue with Google" }).click();
    const redirectTo = new URL((await authorization).url()).searchParams.get("redirect_to");
    expect(redirectTo).toBeTruthy();
    const callback = new URL(redirectTo!);
    expect(callback.origin).toBe(origin);
    expect(callback.pathname).toBe("/callback");
    expect(callback.searchParams.get("next")).toBe(expected);
  });
}

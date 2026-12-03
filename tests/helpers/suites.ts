export const suites: Record<string, string[]> = {
  preview: ["smoke", "daily-review-ledger", "log-ingredient-drawer-accessibility",
    "semantic-link-controls", "theme-ownership", "calendar-day-agreement", "preview-mode-label"],
  mobile: ["mobile-component-clipping"],
  mock: ["coach", "coach-rich-inline"],
  staging: ["auth-returns", "coach-mobile-overflow", "daily-review-mobile", "grocery-mobile",
    "mobile-persistence-journeys", "mobile-route-containment", "recipe-planning",
    "workouts-progressive-disclosure", "log-ingredient-drawer-accessibility"],
  live: ["coach", "testflight-live-coach", "mobile-persistence-journeys"],
  candidate: ["testflight-live-coach", "testflight-authenticated-persistence", "mobile-component-clipping"],
};

export function isPreviewSuite(suite: string) {
  return ["preview", "mock", "mobile"].includes(suite);
}

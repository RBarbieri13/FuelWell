// Captures every marketing and product route at 390 and 1280: a full-page
// screenshot, the visible text and every interactive element with its
// accessible name. Run before and after a restyle, then diff the JSON to prove
// nothing was removed and marketing did not move.
//   node tools/design/pl-capture.cjs <outDir> [baseURL] [--only=substring]
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const outDir = process.argv[2];
const base = (process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "http://localhost:3140").replace(/\/$/, "");
const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);
if (!outDir) throw new Error("usage: pl-capture.cjs <outDir> [baseURL] [--only=substring]");

const marketing = ["/", "/about", "/contact", "/features", "/founders-100", "/founders-100/signup", "/terms",
  "/v2", "/v2/about", "/v2/features", "/v2/founders-100"];
const product = ["/login", "/signup", "/forgot-password", "/app/dashboard", "/app/dashboard/score", "/app/log",
  "/app/coach", "/app/coach/attachments", "/app/coach/menu-review", "/app/recipes", "/app/grocery-list",
  "/app/progress", "/app/daily-review", "/app/nutrition", "/app/fitness", "/app/activity", "/app/workouts",
  "/app/recovery", "/app/meal-plan", "/app/profile", "/app/settings", "/app/onboarding", "/app/update-password",
  "/app/launch-preflight", "/preview", "/preview/new-user", "/ios-preview", "/privacy", "/support",
  "/this-route-does-not-exist"];
const viewports = [{ name: "390", width: 390, height: 844 }, { name: "1280", width: 1280, height: 900 }];
const slug = (route) => (route === "/" ? "home" : route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-"));

async function inventory(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const name = (el) => (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") ||
      el.getAttribute("title") || el.getAttribute("name") || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const controls = [...document.querySelectorAll(
      "a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=link],[role=menuitem]")]
      .filter(visible)
      .map((el) => ({
        tag: el.tagName.toLowerCase(), role: el.getAttribute("role") || "", type: el.getAttribute("type") || "",
        name: name(el), href: el.getAttribute("href") || "", testid: el.getAttribute("data-testid") || "",
        w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height),
      }));
    const de = document.documentElement;
    return {
      title: document.title,
      text: document.body.innerText.replace(/\n{2,}/g, "\n").trim(),
      headings: [...document.querySelectorAll("h1,h2,h3")].filter(visible).map((h) => h.tagName + ": " + h.innerText.replace(/\s+/g, " ").trim()),
      controls,
      overflowX: de.scrollWidth - de.clientWidth,
      bodyFont: getComputedStyle(document.body).fontFamily,
      h1Font: document.querySelector("h1") ? getComputedStyle(document.querySelector("h1")).fontFamily : "",
    };
  });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const result = {};
  let routes = [...marketing.map((r) => ["marketing", r]), ...product.map((r) => ["product", r])];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
    if (vp === viewports[0]) {
      try {
        await page.goto(base + "/app/workouts", { waitUntil: "networkidle", timeout: 60000 });
        const href = await page.locator('a[href^="/app/workouts/"]').first().getAttribute("href", { timeout: 5000 });
        if (href) routes.push(["product", href], ["product", href.replace(/\/$/, "") + "/live"]);
      } catch { /* the workout detail routes are skipped when no link is found */ }
    }
    for (const [scope, route] of routes) {
      if (only && !route.includes(only)) continue;
      errors.length = 0;
      const key = `${slug(route)}@${vp.name}`;
      try {
        const response = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(outDir, key + ".png"), fullPage: true });
        result[key] = { scope, route, viewport: vp.name, status: response ? response.status() : 0, finalUrl: page.url().replace(base, ""),
          ...(await inventory(page)), pageErrors: [...errors] };
      } catch (e) {
        result[key] = { scope, route, viewport: vp.name, error: String(e.message).slice(0, 300) };
      }
      process.stdout.write(`${key} ${result[key].status || "ERR"}\n`);
    }
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, "inventory.json"), JSON.stringify(result, null, 1));
})();

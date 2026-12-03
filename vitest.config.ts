import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Playwright owns tests/*.spec.ts; vitest only matches tests/unit/**/*.test.ts(x)
// so the two runners never collide. Tests stay in node unless a file opts in
// with a `// @vitest-environment jsdom` docblock.
export default defineConfig({
  resolve: {
    alias: {
      "server-only": "next/dist/compiled/server-only/empty.js",
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"],
  },
});

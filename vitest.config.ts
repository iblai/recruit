import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) }],
  },
  test: {
    include: ["__tests__/**/*.test.{ts,tsx}"],
    // The SDK's ESM imports `next/navigation` without an extension; bundled, it loads.
    deps: {
      optimizer: {
        ssr: {
          enabled: true,
          include: [
            "@iblai/iblai-js/data-layer",
            "@iblai/iblai-js/web-utils",
            "@iblai/iblai-js/web-containers/next",
          ],
        },
      },
    },
    // Constitution VI: every pure module at 95 % of lines; hooks and pages are journey-proven.
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts"],
      exclude: ["lib/**/use-*.ts", "**/*.d.ts"],
      thresholds: { lines: 95, perFile: true },
    },
  },
});

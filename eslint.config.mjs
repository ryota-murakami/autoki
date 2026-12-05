import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright writes these while `pnpm test:e2e` runs. `pnpm build` lints afterwards.
    "test-results/**",
    "playwright-report/**",
    "playwright-report-visual/**",
    "blob-report/**",
    "coverage-e2e/**",
    // Worktrees are full checkouts. Lint the branch that is open, not the copy.
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".cache/**",
    ".research/**",
    "artifacts/**",
    "next-env.d.ts",
    // An exact copy of the app's drawing: it is changed there, never here.
    "src/components/nubi-drawing.js",
  ]),
]);

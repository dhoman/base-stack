import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    // Existing components predate these React compiler lint rules. Migrate
    // them separately before enabling the rules repository-wide.
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/static-components": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "convex/_generated/**",
    "node_modules/**",
    "tailwind.config.ts",
    "next-env.d.ts",
  ]),
]);

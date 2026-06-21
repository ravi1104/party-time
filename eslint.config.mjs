import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [
      ".next/**",
      ".next-stale-*/**",
      "node_modules/**",
      "realtime-server/**",
      "scripts/**",
      // These are intentionally CommonJS entry points, executed directly by Node.
      "server.js",
      "ztest.js",
    ],
  },
  ...nextVitals,
  ...nextTypescript,
];

export default config;

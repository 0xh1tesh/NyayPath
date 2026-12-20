import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// Mirror the default Amplify headers on the local production preview.
const headerBlock = readFileSync("infra/template.yaml", "utf8")
  .split(/CustomHeaders: (?:!Sub )?\|/)[1]
  .split("      Tags:")[0];
const headers = Object.fromEntries(
  Array.from(
    headerBlock.matchAll(/- key: ([\w-]+)\s+value: (.+)/g),
    ([, key, value]) => [key, value.trim().replace(/^"|"$/g, "")],
  ),
);
if (!headers["Content-Security-Policy"]) throw Error("Missing preview headers");
export default defineConfig({
  plugins: [react()],
  preview: { headers },
  build: { license: { fileName: "third-party.txt" } },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.playwright-mcp/**",
        "**/.aws*/**",
        "**/private/**",
        "**/uploads/**",
      ],
    },
  },
  worker: { format: "es" },
});

import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import base from "../playwright.config.mjs";

export default defineConfig({
  ...base,
  testDir: ".",
  webServer: base.webServer.map((server) => ({ ...server, cwd: fileURLToPath(new URL("../", import.meta.url)) })),
  outputDir: "../test-results/storytiva-independent",
  reporter: [["list"], ["html", { open: "never", outputFolder: fileURLToPath(new URL("../playwright-report/storytiva-independent/", import.meta.url)) }]],
  use: { ...base.use, screenshot: "only-on-failure" },
});

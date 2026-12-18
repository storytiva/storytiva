import { defineConfig } from "@playwright/test";
import { appUrl, fakeUrl, user } from "./qa/browser/fixtures.mjs";

export default defineConfig({
  testDir: "./qa/browser",
  workers: 1, // Cases share a single local backend; each resets the fixture.
  timeout: 45_000,
  use: {
    baseURL: appUrl,
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: [
    {
      name: "Local test services",
      command: "node qa/browser/fake-services.mjs",
      url: fakeUrl + "/__state",
      reuseExistingServer: false,
    },
    {
      name: "Storytiva",
      command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3147",
      url: appUrl + "/login",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NODE_OPTIONS: "--import=./qa/browser/provider-preload.mjs",
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_PUBLIC_SUPABASE_URL: fakeUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "story-test-fake-public-key",
        NEXT_PUBLIC_SITE_URL: appUrl,
        STORYTIVA_AI: "test",
        STORYTIVA_SIGNUPS: "invite",
        STORYTIVA_AI_TEST_USER_ID: user.id,
        // A local stand-in for Storytiva Cloud (the private hosted service).
        STORYTIVA_CLOUD_URL: fakeUrl,
        STORYTIVA_CLOUD_SECRET: "story-test-fake-secret",
        STORYTIVA_BUY_PRO_URL: "https://example.test/buy-pro",
      },
    },
  ],
});

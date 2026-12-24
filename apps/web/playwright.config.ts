import { defineConfig, devices } from "@playwright/test";

const { CHROME } = process.env;
const use = CHROME ? { launchOptions: { executablePath: CHROME, args: ["--no-sandbox"] } } : { channel: "chrome" };

// Tests the finished files, as visitors get them: npm run build && npm run test:browser
export default defineConfig({
  testDir: "browser",
  timeout: 40_000,
  expect: { timeout: 10_000 },
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://127.0.0.1:7300", timezoneId: "Europe/London", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...use, viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"], ...use } },
  ],
  webServer: { command: "python3 -m http.server 7300 --bind 127.0.0.1 --directory out", stderr: "ignore", url: "http://127.0.0.1:7300", reuseExistingServer: !process.env.CI },
});

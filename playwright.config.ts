// Cross-browser / mobile end-to-end checks (`npm run test:e2e`).
// Runs the production build (vite preview) in Chromium, Firefox and WebKit (Safari's engine)
// on desktop, phone, landscape-phone, small-phone and tablet profiles.
// Headless browsers render with software GL, so frame rates are low and timeouts generous.
// Real iOS Safari can't run here; the WebKit iPhone/iPad profiles are the closest automated check.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4173);

// A run that sets up software GL (LIBGL_ALWAYS_SOFTWARE: CI's browser-smoke job and tools/browser-test.sh, both
// headed under Xvfb) has Chromium draw with it. Chromium's GPU blocklist refuses Mesa's llvmpipe: WebGL then falls
// back to SwiftShader and compositing to software, which reads every WebGL frame back on the page's main thread.
// The page answered nothing for a frame at a time (one to two seconds on the runner), so every action crawled and
// tests ran out of time (docs/REPO_AUDIT.md, CI's software GL). Headless Chromium keeps SwiftShader either way.
const softwareGL = /^(1|true|yes|y)$/i.test(process.env.LIBGL_ALWAYS_SOFTWARE ?? '');
const chromiumGL = softwareGL ? { launchOptions: { args: ['--ignore-gpu-blocklist'] } } : {};

export default defineConfig({
  testDir: './e2e',
  outputDir: process.env.E2E_OUTPUT_DIR ?? './e2e-results',
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: process.env.E2E_REPORT_DIR ?? 'e2e-report', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx vite build --logLevel warn && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    // An occupied port may belong to a different project on this workstation.
    // Fail explicitly instead of silently running the suite against that app.
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    // desktop
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, ...chromiumGL } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 720 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } } },
    // phones & tablets, each in the engine it ships with
    { name: 'mobile-chrome', use: { ...devices['Pixel 10'], ...chromiumGL } },
    { name: 'mobile-safari', use: { ...devices['iPhone 17 Pro'] } },
    { name: 'small-phone', use: { ...devices['iPhone SE (3rd gen)'] } },
    { name: 'phone-landscape', use: { ...devices['iPhone 17 landscape'] } },
    { name: 'tablet', use: { ...devices['iPad Pro 11 landscape'] } },
  ],
});

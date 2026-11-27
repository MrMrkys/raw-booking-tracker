import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests. Two groups:
 * - public: sign-in page, refused sign-in, locked pages and endpoints. Runs against a local build with no database.
 * - booking flow: signs in and creates, edits and deletes a test booking. Runs only when E2E_BASE_URL and the
 *   E2E_EMAIL / E2E_PASSWORD of an admin on a TEST database are set, and refuses to run against production.
 * Run: npm run e2e -- --trace off
 */
const external = process.env.E2E_BASE_URL
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: external ?? 'http://localhost:3100', trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external ? undefined : {
    command: 'npm run build && npx next start -p 3100',
    url: 'http://localhost:3100/login',
    timeout: 300_000,
    reuseExistingServer: true,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:9',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'e2e-no-database',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
})

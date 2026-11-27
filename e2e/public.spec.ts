import { expect, test } from '@playwright/test'

const GENERIC = 'Sign-in did not work. Please try again or contact your administrator.'

test.describe('public pages and locked doors', () => {
  test('the sign-in page offers Google sign-in', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('button', { name: /google/i }).first()).toBeVisible()
    await expect(page.getByLabel('Password')).toHaveCount(0)
  })

  test('app pages send a signed-out visitor to sign in', async ({ page }) => {
    for (const path of ['/dashboard', '/bookings', '/admin/users', '/admin/reassign', '/admin/backups']) {
      await page.goto(path)
      await expect(page, `${path} should redirect`).toHaveURL(/\/login/)
    }
  })

  test('a refused Google sign-in shows only the generic message', async ({ page }) => {
    await page.goto('/auth/callback?error=server_error&error_description=Database+error+saving+new+user')
    await expect(page).toHaveURL(/\/login\?error=signin/)
    await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveText(GENERIC)
    await expect(page.getByText(/database|rawtravel\.com accounts/i)).toHaveCount(0)
  })

  test('the backup and Insightly endpoints refuse calls without their secret', async ({ request }) => {
    const backup = await request.get('/api/backup')
    expect([401, 503]).toContain(backup.status())
    const intake = await request.post('/api/insightly', { data: { id: 1 } })
    expect([401, 503]).toContain(intake.status())
  })

  test('the admin backup download is not reachable signed out', async ({ request }) => {
    const r = await request.get('/admin/backups/file?name=2026-11-27.json.gz&as=sql', { maxRedirects: 0 })
    expect(r.status()).toBeGreaterThanOrEqual(300)
    expect(r.status()).toBeLessThan(400)
    expect(r.headers()['location']).toMatch(/\/login/)
  })
})

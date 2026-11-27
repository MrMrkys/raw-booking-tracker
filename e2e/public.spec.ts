import { expect, test } from '@playwright/test'

const GENERIC = 'Sign-in did not work. Check that you chose your RAW Travel Google account, then try again. If it still does not work, ask your manager or an administrator.'

test.describe('public pages and locked doors', () => {
  test('the sign-in page offers Google sign-in', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('button', { name: /google/i }).first()).toBeVisible()
    await expect(page.getByLabel('Password')).toHaveCount(0)
  })

  test('the home page is the sign-in screen, and the privacy and terms pages are public', async ({ page }) => {
    for (const path of ['/', '/login']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: 'RAW Booking Tracker' })).toBeVisible()
      await expect(page.getByRole('img', { name: 'RAW Travel' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Legal' }).getByRole('link', { name: 'Privacy Policy' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Legal' }).getByRole('link', { name: 'Terms of Service' })).toBeVisible()
    }
    await expect(page).toHaveTitle('Sign in · RAW Booking Tracker')
    for (const [path, heading] of [['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service']]) {
      await page.goto(path)
      await expect(page, `${path} should stay public`).toHaveURL(new RegExp(path))
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: heading })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/')
      await expect(page.locator('body')).not.toContainText('@rawtravel.com')
    }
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

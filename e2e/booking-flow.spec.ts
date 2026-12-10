import { expect, test, type Page } from '@playwright/test'
import { createServerClient } from '@supabase/ssr'

/**
 * The main booking flow, end to end in a real browser against a real database.
 * The app has Google sign-in only, so the test signs in to the TEST Supabase project directly (an admin user with a
 * password, made in that project only) and hands the session cookies to the browser.
 * Needs E2E_BASE_URL, E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY, E2E_EMAIL and E2E_PASSWORD.
 * It creates one booking with an E2E- trip code and deletes it at the end. It never runs against production.
 */
const base = process.env.E2E_BASE_URL ?? ''
const sbUrl = process.env.E2E_SUPABASE_URL ?? ''
const sbKey = process.env.E2E_SUPABASE_ANON_KEY ?? ''
const email = process.env.E2E_EMAIL ?? ''
const password = process.env.E2E_PASSWORD ?? ''
const PRODUCTION = /^https:\/\/raw-booking-tracker\.vercel\.app/i
const LIVE_PROJECT = /xkibzgvuwaidhlydilae/

test.skip(!base || !sbUrl || !sbKey || !email || !password, 'Set E2E_BASE_URL, E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY, E2E_EMAIL and E2E_PASSWORD (an admin on a test database) to run the booking flow')
test.skip(LIVE_PROJECT.test(sbUrl), 'The booking flow writes data, so it never runs against the live Supabase project')
test.skip(PRODUCTION.test(base), 'The booking flow writes data, so it never runs against production')
test.describe.configure({ mode: 'serial' })

async function signIn(page: Page) {
  const jar: { name: string; value: string }[] = []
  const sb = createServerClient(sbUrl, sbKey, { cookies: { getAll: () => jar, setAll: (c) => { for (const x of c) jar.push({ name: x.name, value: x.value }) } } })
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Test sign-in failed: ${error.message}`)
  await page.context().addCookies(jar.map((c) => ({ ...c, url: base })))
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/dashboard/)
}

test('create, work on, find and delete a booking', async ({ page }) => {
  const code = `E2E-${Date.now()}`
  await signIn(page)

  // Create
  await page.goto('/bookings/new/camino')
  await page.getByLabel('First name').first().fill('Test')
  await page.getByLabel('Surname').first().fill('Traveller')
  await page.getByRole('tab', { name: 'Booking details' }).click()
  await page.getByLabel('Route').selectOption({ index: 1 })
  await page.locator('[name="trip_code"]').fill(code)
  await page.getByLabel('Trip start date').fill('2030-05-01')
  await page.getByRole('button', { name: 'Create booking' }).click()
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}/)
  const url = page.url().split('?')[0]
  await expect(page.getByText('Test Traveller').first()).toBeVisible()

  // Checklist: mark one item done
  await page.getByRole('tab', { name: /Checklist/ }).click()
  const docs = page.getByLabel('Docs ready status')
  const done = await docs.locator('option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value).find((v) => v !== 'not_started' && v !== 'pending') ?? '')
  await docs.selectOption(done)
  await page.getByLabel('Docs ready note').fill('Checked by the browser test')
  await docs.locator('xpath=ancestor::form').getByRole('button', { name: 'Save' }).click()
  await page.getByRole('tab', { name: /Checklist/ }).click()
  await expect(page.getByLabel('Docs ready note')).toHaveValue('Checked by the browser test')

  // Note
  await page.getByRole('tab', { name: /Notes/ }).click()
  await page.getByLabel('Note', { exact: true }).fill('Note from the browser test')
  await page.getByRole('button', { name: /Add note/ }).click()
  await page.getByRole('tab', { name: /Notes/ }).click()
  await expect(page.getByText('Note from the browser test')).toBeVisible()

  // Find it in the list
  await page.goto(`/bookings?q=${encodeURIComponent(code)}&status=any`)
  await expect(page.getByText(code).first()).toBeVisible()

  // Delete it (admin)
  await page.goto(`${url}?delete=1`)
  await page.getByLabel(/Type DELETE to confirm/).fill('DELETE')
  await page.getByRole('button', { name: 'Delete booking' }).click()
  await expect(page).toHaveURL(/\/bookings(\?|$)/)
  await page.goto(url)
  await expect(page.getByText('Test Traveller')).toHaveCount(0)
})

test('bulk reassign and backups pages open for an admin', async ({ page }) => {
  await signIn(page)
  await page.goto('/admin/reassign')
  await expect(page.getByRole('heading', { name: 'Reassign bookings' })).toBeVisible()
  await page.goto('/admin/backups')
  await expect(page.getByRole('heading', { name: 'Backups' })).toBeVisible()
})

test('the bell stays on every page and keeps to one destination', async ({ page }) => {
  const task = `E2E bell ${Date.now()}`
  await signIn(page)
  const bell = page.getByRole('button', { name: /^Notifications/ })
  await page.goto('/destination?to=uk&back=/tasks')
  await page.goto('/tasks?new=1')
  await page.getByLabel('Assigned to').selectOption({ label: await page.getByRole('button', { name: /^Account menu for/ }).getAttribute('title') ?? '' })
  await page.getByLabel('Due date').fill('2030-01-05')
  await page.getByLabel('Task', { exact: true }).fill(task)
  await page.getByRole('button', { name: 'Assign task' }).click()
  await expect(page.getByRole('cell', { name: task })).toBeVisible()
  const listed = page.getByRole('dialog', { name: 'Notifications' }).getByText(task)
  await page.getByRole('link', { name: 'Help', exact: true }).first().click()
  await expect(page).toHaveURL(/\/help/)
  await bell.click()
  await expect(listed).toBeVisible()
  await page.goto('/destination?to=camino&back=/dashboard')
  const loaded = page.waitForResponse('**/api/bell')
  await page.reload()
  await loaded
  await bell.click()
  await expect(page.getByRole('dialog', { name: 'Notifications' }).getByText(/Camino Route/)).toBeVisible()
  await expect(listed).toHaveCount(0)
  await page.goto('/destination?to=uk&back=/tasks')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('row', { name: new RegExp(task) }).getByRole('button', { name: 'Delete task' }).click()
})

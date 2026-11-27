import { expect, test, type Page } from '@playwright/test'

/**
 * The main booking flow, end to end in a real browser against a real database.
 * Needs E2E_BASE_URL, E2E_EMAIL and E2E_PASSWORD for an ADMIN on a TEST Supabase project with PASSWORD_LOGIN=true.
 * It creates one booking with an E2E- trip code and deletes it at the end. It never runs against production.
 */
const base = process.env.E2E_BASE_URL ?? ''
const email = process.env.E2E_EMAIL ?? ''
const password = process.env.E2E_PASSWORD ?? ''
const PRODUCTION = /^https:\/\/raw-booking-tracker\.vercel\.app/i

test.skip(!base || !email || !password, 'Set E2E_BASE_URL, E2E_EMAIL and E2E_PASSWORD (an admin on a test database) to run the booking flow')
test.skip(PRODUCTION.test(base), 'The booking flow writes data, so it never runs against production')
test.describe.configure({ mode: 'serial' })

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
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
  await page.getByRole('button', { name: /Save note/ }).click()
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

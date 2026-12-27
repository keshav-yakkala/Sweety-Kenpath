import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { slots, messages } from '../../shared/model.js'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const email = 'browser@example.org'
const password = 'just-a-browser-test'

async function register(page: Page, address: string) {
  await page.goto('/')
  await button(page, 'Create an account').click()
  await page.getByLabel('Name', { exact: true }).fill('Sam Test')
  await page.getByLabel('Email address').fill(address)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Create account').click()
  await expect(page.getByText('No readings yet.', { exact: false })).toBeVisible()
}
async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(
    results.violations.map((v) => ({
      id: v.id,
      errors: v.nodes.map((n) => [n.target, n.failureSummary]),
    })),
  ).toEqual([])
}

test('register, validate, edit, fill the day, sign back in and delete', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await register(page, email)
  await axe(page)
  await button(page, 'Add reading').click()
  const value = page.getByLabel('Glucose value', { exact: true })
  const save = button(page, 'Save reading')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText(messages.missing)
  await value.fill('86.5')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText(messages.range)
  await value.fill('105')
  await page.getByLabel('After lunch', { exact: true }).check()
  await save.click()
  await expect(page.getByLabel('Daily summary')).toContainText('105.0')
  await button(page, 'Add reading').click()
  await value.fill('111')
  await page.getByLabel('After lunch', { exact: true }).check()
  await save.click()
  await expect(page.getByRole('alert')).toHaveText(
    'You already have an After lunch reading for this date.',
  )
  await page.keyboard.press('Escape')
  await button(page, 'Edit After lunch').click()
  await value.fill('120')
  await button(page, 'Save changes').click()
  await expect(page.getByLabel('Daily summary')).toContainText('120.0')
  for (const [slot, v] of [
    [slots[0], '90'],
    [slots[1], '115'],
    [slots[3], '101'],
  ] as const) {
    await button(page, 'Add ' + slot).click()
    await value.fill(v)
    await save.click()
    await expect(page.getByRole('dialog')).not.toBeVisible()
  }
  await expect(page.getByLabel('Daily summary')).toContainText('106.5')
  await button(page, 'Add reading').click()
  await value.fill('99')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText(messages.full)
  await button(page, 'Cancel').click()
  await button(page, 'Previous day').click()
  await expect(page.getByText('No readings yet.', { exact: false })).toBeVisible()
  await button(page, 'Today').click()
  await expect(button(page, 'Edit After dinner')).toBeVisible()
  await page.getByRole('button', { name: /account$/i }).click()
  await button(page, 'Sign out').click()
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Sign in').click()
  await button(page, 'Delete After lunch').click()
  await button(page, 'Cancel').click()
  await button(page, 'Delete After lunch').click()
  await button(page, 'Delete reading').click()
  await expect(button(page, 'Add After lunch')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Daily summary')).toContainText('102.0')
  expect(errors).toEqual([])
})

test('mobile layout, date moves, error recovery and automated accessibility checks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(button(page, 'Sign in')).toBeVisible()
  await axe(page)
  await register(page, 'mobile@example.org')
  await axe(page)
  await button(page, 'Add After breakfast').click()
  await axe(page)
  await page.getByLabel('Glucose value', { exact: true }).fill('95')
  await page.getByLabel('Date', { exact: true }).fill('9999-12-31')
  await button(page, 'Save reading').click()
  await expect(page.getByRole('alert')).toHaveText(messages.future)
  await page.getByLabel('Date', { exact: true }).fill('2024-02-29')
  await button(page, 'Save reading').click()
  await expect(page.getByLabel('Report date')).toHaveValue('2024-02-29')
  await expect(page.getByLabel('Daily summary')).toContainText('95.0')
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
  await page.route(
    '**/reports?*',
    (route) => route.fulfill({ status: 500, json: { error: 'Test outage' } }),
    { times: 1 },
  )
  await button(page, 'Next day').click()
  await expect(page.getByRole('alert')).toContainText('Test outage')
  await button(page, 'Try again').click()
  await expect(page.getByText('No readings yet.', { exact: false })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Monthly reports' })).toContainText('95.0')
})
test('browse multiple pages and explore chart readings by keyboard', async ({ page }) => {
  await register(page, 'history@example.org')
  for (let i = 1; i <= 13; i++) {
    const result = await page.request.post('/readings', {
      headers: { 'X-Sweety': '1' },
      data: { date: '2024-03-' + String(i).padStart(2, '0'), slot: slots[0], value: 100 + i },
    })
    expect(result.status()).toBe(201)
  }
  await button(page, 'History').click()
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await button(page, 'Next').click()
  await expect(page.getByText('Page 2 of 2')).toBeVisible()
  await page.getByRole('button', { name: /1 Mar 2024/ }).click()
  await expect(page.getByLabel('Daily summary')).toContainText('101.0')
  await page.getByLabel('Report date').fill('2024-03-13')
  const slider = page.getByRole('slider', { name: 'Explore chart by day' })
  await expect(slider).toHaveAttribute('aria-valuetext', '13 Mar · 113.0 mg/dl')
  await slider.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(slider).toHaveAttribute('aria-valuetext', '12 Mar · 112.0 mg/dl')
  await page.getByLabel('Chart series').selectOption({ label: slots[0] })
  await expect(slider).toHaveAttribute('aria-valuetext', '13 Mar · 113 mg/dl')
  await axe(page)
  await page.getByLabel('Chart period').selectOption('previous')
  await expect(page.getByText('No readings to plot for this period.')).toBeVisible()
})

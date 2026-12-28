import { readFile } from 'node:fs/promises'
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

async function addExamples(page: Page) {
  for (const [date, slot, value] of [
    ['2024-02-01', slots[1], 105],
    ['2024-02-29', slots[0], 110],
    ['2024-03-01', slots[1], 115],
    ['2024-03-29', slots[0], 135],
    ['2024-03-30', slots[0], 140],
  ] as const) {
    const result = await page.request.post('/readings', {
      headers: { 'X-Sweety': '1' },
      data: { date, slot, value },
    })
    expect(result.status()).toBe(201)
  }
}

async function downloadCsv(page: Page, label: string) {
  const downloaded = page.waitForEvent('download')
  await button(page, label).click()
  const file = await downloaded
  expect(file.suggestedFilename()).toBe('sweety-readings.csv')
  return await readFile(await file.path(), 'utf8')
}

test('apply history filters, recover from empty results and download the applied CSV', async ({
  page,
}) => {
  await register(page, 'filters@example.org')
  await addExamples(page)
  await button(page, 'History').click()
  await expect(page.getByRole('heading', { name: '5 readings' })).toBeVisible()
  const from = page.getByLabel('From', { exact: true })
  const to = page.getByLabel('To', { exact: true })
  const search = page.getByRole('searchbox')
  await from.fill('2024-03-29')
  await to.fill('2024-02-29')
  await button(page, 'Apply filters').click()
  await expect(page.getByRole('alert')).toContainText('Start date must be on or before end date.')
  await from.fill('2024-02-29')
  await to.fill('2024-03-29')
  await page.getByRole('combobox', { name: 'Time slot' }).selectOption(slots[0])
  await search.fill('fasting')
  await button(page, 'Apply filters').click()
  await expect(page.getByRole('heading', { name: '2 readings' })).toBeVisible()
  await search.fill('600')
  const csv = await downloadCsv(page, 'Export CSV')
  expect(csv).toBe(
    'Date,Time slot,Glucose (mg/dl)\r\n2024-03-29,"Morning (fasting)",135\r\n2024-02-29,"Morning (fasting)",110\r\n',
  )
  await button(page, 'Apply filters').click()
  await expect(button(page, 'Export CSV')).toBeDisabled()
  await button(page, 'Clear filters').click()
  await expect(search).toHaveValue('')
  await expect(page.getByRole('heading', { name: '5 readings' })).toBeVisible()
  await page.route('**/readings/export.csv*', (r) => r.fulfill({ status: 500 }), { times: 1 })
  await button(page, 'Export CSV').click()
  await expect(page.getByRole('alert')).toHaveText('Export failed. Try again.')
  expect((await downloadCsv(page, 'Export CSV')).trim().split('\n')).toHaveLength(6)
  await expect(page.getByRole('alert')).not.toBeVisible()
})

test('compare matching days, export full calendar periods and open a leap day', async ({
  page,
}) => {
  await register(page, 'calendar@example.org')
  await addExamples(page)
  await page.getByLabel('Report date').fill('2024-03-31')
  await button(page, 'Compare periods').click()
  await expect(page.getByLabel('Matched comparison')).toContainText('29 days each')
  await expect(page.getByLabel('Matched comparison')).toContainText('+17.5')
  const chart = page.getByRole('slider')
  await expect(chart).toHaveAttribute('max', '29')
  await expect(chart).toHaveAttribute(
    'aria-valuetext',
    '29 Mar · 135.0 mg/dl / 29 Feb · 110.0 mg/dl',
  )
  await chart.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(chart).toHaveAttribute('aria-valuetext', '28 Mar · No reading / 28 Feb · No reading')
  await page.keyboard.press('Home')
  await expect(chart).toHaveAttribute('aria-valuetext', '1 Mar · 115.0 mg/dl / 1 Feb · 105.0 mg/dl')
  await page.keyboard.press('Escape')
  expect(await downloadCsv(page, 'Export Mar CSV')).toContain('2024-03-30')
  const feb = await downloadCsv(page, 'Export Feb CSV')
  expect(feb).toContain('2024-02-29')
  expect(feb).not.toContain('2024-03')
  await button(page, 'Feb 2024').click()
  await page.getByRole('button', { name: /29 Feb 2024, 1 of 4/ }).click()
  await expect(page.getByLabel('Daily summary')).toContainText('110.0')
  await expect(page.getByLabel('Report date')).toHaveValue('2024-02-29')
})

test('mobile theme, quick add and navigation remain usable at small widths', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await register(page, 'theme@example.org')
  await button(page, 'Dark mode').click()
  await page.reload()
  await expect(button(page, 'Light mode')).toBeVisible()
  await button(page, 'Add After dinner').click()
  await expect(page.getByRole('radio', { name: 'After dinner' })).toBeChecked()
  await page.getByLabel('Glucose value', { exact: true }).fill('111')
  await button(page, 'Save reading').click()
  await expect(page.getByText('1/4 logged')).toBeVisible()
  for (const view of ['Reports', 'History']) {
    await button(page, view).click()
    await expect(
      page.getByRole('heading', { name: view === 'Reports' ? 'Reading calendar' : '1 reading' }),
    ).toBeVisible()
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await axe(page)
  }
  await button(page, 'Light mode').click()
  await button(page, 'Last 7 days').click()
  await expect(page.getByRole('heading', { name: '1 reading' })).toBeVisible()
  await button(page, 'Reset').click()
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('')
})

test('doctor sees assigned reports, filters the roster and cannot change or download readings', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/')
  await page.getByLabel('Email address').fill('doctor@example.org')
  await page.getByLabel('Password', { exact: true }).fill('fictional-doctor')
  await button(page, 'Sign in').click()
  await expect(page.getByLabel('Daily summary')).toContainText('129.0')
  await expect(page.getByText('Read only')).toBeVisible()
  await expect(button(page, 'Add reading')).toHaveCount(0)
  await expect(button(page, 'Edit After lunch')).toHaveCount(0)
  await expect(button(page, 'History')).toHaveCount(0)
  expect((await page.request.get('/readings/export.csv')).status()).toBe(403)
  await axe(page)
  await button(page, 'Reports').click()
  await expect(page.getByRole('button', { name: /export/i })).toHaveCount(0)
  await expect(page.getByLabel('Monthly reports')).toContainText('129.0')
  for (const width of [320, 390, 768, 910, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 880 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Dark mode').click()
  await button(page, 'Switch patient').click()
  const filter = page.getByRole('searchbox')
  await expect(filter).toBeFocused()
  await filter.fill('missing')
  await expect(page.getByText('No assigned patients match that name.')).toBeVisible()
  await filter.fill('uma')
  await expect(page.getByRole('button', { name: /Ari Test/ })).toHaveCount(0)
  await axe(page)
  await page.getByRole('button', { name: /Uma Test/ }).click()
  await expect(page.getByText('No readings yet.')).toBeVisible()
  await expect(page.getByLabel('Daily summary')).not.toContainText('129.0')
  await expect(button(page, 'Add After dinner')).toHaveCount(0)
  await button(page, 'Switch patient').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(errors).toEqual([])
})

test('the seven-day strip navigates across month and year boundaries', async ({ page }) => {
  await register(page, 'week@example.org')
  await page.getByLabel('Report date').fill('2025-01-03')
  const week = page.getByRole('region', { name: /Seven days/ })
  await expect(week.getByRole('button')).toHaveCount(7)
  await week.getByRole('button', { name: /31 Dec 2024/ }).click()
  await expect(page.getByLabel('Report date')).toHaveValue('2024-12-31')
  await expect(week.getByRole('button', { name: /31 Dec 2024/ })).toHaveAttribute(
    'aria-current',
    'date',
  )
})

test('keyboard exploration opens a plotted day and the calendar moves by full weeks', async ({
  page,
}) => {
  await register(page, 'chart-dates@example.org')
  await addExamples(page)
  await page.getByLabel('Report date').fill('2024-03-31')
  const range = page.getByRole('slider')
  await expect(range).toHaveAttribute('max', '31')
  await range.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: /Open daily log for 30 Mar 2024/ })).toContainText(
    '140.0 mg/dl',
  )
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Report date')).toHaveValue('2024-03-30')
  await expect(page.getByLabel('Daily summary')).toContainText('140.0')
  await button(page, 'Reports').click()
  await expect(page.getByRole('heading', { name: 'Your reports' })).toBeFocused()
  for (const width of [320, 360, 390, 414, 768, 820, 1024]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
  await button(page, 'Feb 2024').click()
  const calendar = page.getByRole('region', { name: 'Reading calendar' })
  await calendar.getByRole('button', { name: /29 Feb 2024,/ }).focus()
  await page.keyboard.press('ArrowUp')
  await expect(calendar.getByRole('button', { name: /22 Feb 2024,/ })).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Report date')).toHaveValue('2024-02-01')
  await expect(page.getByLabel('Daily summary')).toContainText('105.0')
})

test('a filtered list survives an edit, a move conflict and a deletion on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await register(page, 'edit-history@example.org')
  await addExamples(page)
  await button(page, 'History').click()
  await page.getByRole('searchbox').fill('2024-03-29')
  await expect(page.getByText('Apply changes to update results and exports.')).toBeVisible()
  await button(page, 'Apply filters').click()
  await expect(page.getByRole('heading', { name: '1 reading' })).toBeVisible()
  await button(page, 'Edit Morning (fasting)').click()
  const date = page.getByLabel('Date', { exact: true })
  const value = page.getByLabel('Glucose value', { exact: true })
  await date.fill('2024-02-29')
  await expect(page.getByText(/1 of 4 already logged/)).toBeVisible()
  await button(page, 'Save changes').click()
  await expect(page.getByRole('alert')).toHaveText(messages.duplicate(slots[0]))
  await date.fill('2024-03-29')
  await value.fill('140')
  await button(page, 'Save changes').click()
  await expect(page.getByRole('button', { name: /29 Mar 2024/ })).toContainText('140')
  await expect(page.getByRole('searchbox')).toHaveValue('2024-03-29')
  await button(page, 'Delete Morning (fasting)').click()
  await expect(button(page, 'Cancel')).toBeFocused()
  await button(page, 'Delete reading').click()
  await expect(button(page, 'Clear filters')).toBeVisible()
  await expect(button(page, 'Export CSV')).toBeDisabled()
  await button(page, 'Reset').click()
  await expect(page.getByRole('heading', { name: '4 readings' })).toBeVisible()
  for (const width of [320, 375, 390, 768, 820, 1100, 1440]) {
    await page.setViewportSize({ width, height: 840 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

test('the journal recovers focus after a cancelled edit and clears when access expires', async ({
  page,
}) => {
  await register(page, 'stale-tab@example.org')
  const add = button(page, 'Add After dinner')
  await add.focus()
  await add.press('Enter')
  await button(page, 'Save reading').click()
  await expect(page.getByLabel('Glucose value', { exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(add).toBeFocused()
  expect((await page.request.post('/auth/logout', { headers: { 'X-Sweety': '1' } })).status()).toBe(
    204,
  )
  await button(page, 'Previous day').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Your session expired.')
  await expect(page.getByLabel('Daily summary')).toHaveCount(0)
})

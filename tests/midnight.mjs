import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const base = process.env.APP_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({
    locale: 'ru-RU',
    timezoneId: 'Asia/Yekaterinburg',
    viewport: { width: 1440, height: 960 },
    colorScheme: 'dark',
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const count = async (n) =>
    page
      .locator('.count')
      .filter({ hasText: String(n) })
      .waitFor()
  const openDay = async (d) =>
    page
      .locator('.pickdate')
      .filter({ hasText: d + ' декабря' })
      .waitFor()
  await page.clock.install({ time: new Date('2026-12-16T23:59:35+05:00') })
  await page.goto(base)
  await openDay(16)
  await count(6)
  await page.locator('#bayFilter').click()
  await page.getByRole('option', { name: 'Пост 1' }).click()
  await count(2)
  await page.locator('[data-action="new"]').first().click()
  await page.locator('[name=client]').fill('Черновик')
  const planned = (await (await page.request.get(base + '/api/visits?today=2026-12-16')).json()).filter(
    (v) => v.date === '2026-12-17',
  )
  assert.ok(planned.length >= 4 && planned.length <= 7)
  assert.ok(planned.every((v) => v.status === 0 && !v.paid))
  const rollover = page.waitForResponse((r) => r.url().includes('visits?today=2026-12-17'))
  await page.clock.fastForward(26_000)
  const rolled = await (await rollover).json()
  const actual = rolled.filter((v) => v.date === '2026-12-17')
  assert.deepEqual(
    actual.map((v) => v.id),
    planned.map((v) => v.id),
  )
  assert.ok(actual.some((v) => v.status === 1 || v.status === 2))
  assert.ok(rolled.filter((v) => v.date < '2026-12-17').every((v) => v.paid && v.status === 3))
  await openDay(17)
  await count(planned.length)
  assert.equal(await page.locator('[name=client]').inputValue(), 'Черновик')
  assert.equal(await page.locator('[name=date]').inputValue(), '2026-12-16')
  await page.locator('[data-action=close]').first().click()
  await page.locator('.row[data-action="view:' + planned[0].id + '"]').waitFor()
  await page.reload()
  await openDay(17)
  await count(planned.length)
  await page.locator('[data-action=prev]').click()
  await openDay(16)
  await page.locator('.row[data-action="view:1"]').waitFor()
  await count(6)
  await page.locator('[data-action=today]').click()
  await openDay(17)
  await page.locator('[data-action=next]').click()
  await openDay(18)
  await count(rolled.filter((v) => v.date === '2026-12-18').length)
  await page.goto(base + '/finance')
  await page.locator('.numbers').waitFor()
  assert.equal(await page.locator('.row.money').count(), planned.length)
  const sums = await page.locator('.numbers b').allTextContents()
  const total = actual.reduce((n, r) => n + r.price, 0)
  const paid = actual.reduce((n, r) => n + (r.paid ? r.price : 0), 0)
  assert.deepEqual(
    sums.map((s) => Number(s.replace(/\D/g, ''))),
    [total, paid, total - paid],
  )
  await page.goto(base + '/clients')
  await count(new Set(rolled.map((v) => v.phone)).size)
  assert.deepEqual(errors, [])
  console.log('Passed local midnight, draft, history, next day, payments and clients')
} finally {
  await browser.close()
}

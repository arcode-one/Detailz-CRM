import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { PNG } from 'pngjs'
import assert from 'node:assert/strict'
const base = process.env.APP_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const failures = [],
  errors = []
async function newPage(colorScheme, width) {
  const page = await browser.newPage({
    colorScheme,
    locale: 'ru-RU',
    timezoneId: 'Asia/Yekaterinburg',
    viewport: { width, height: width === 390 ? 844 : 960 },
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('response', (r) => {
    if (r.status() >= 400 && ![400, 409].includes(r.status())) errors.push(r.status() + ' ' + r.url())
  })
  await page.clock.setFixedTime(new Date('2026-12-16T12:15:00+05:00'))
  return page
}
const ready = async (p) => {
  await p.locator('header .brand').waitFor()
  await p.evaluate(() => document.fonts.ready)
  await p.addStyleTag({
    content: '*, *::after, *::before {transition:none!important;animation:none!important}',
  })
}
const shots = [
  ['schedule', ''],
  ['visit', 'view:1'],
  ['new', 'new'],
  ['clients', 'tab:1'],
  ['services', 'tab:2'],
  ['finance', 'tab:3'],
  ['empty', 'next'],
  ['system', 'design'],
]
async function compare(mode, width) {
  const p = await newPage(mode, width)
  const prefix = mode === 'light' ? '' : 'dark/'
  fs.mkdirSync('test-results/' + prefix, { recursive: true })
  for (const [name, action] of shots) {
    if (width === 390 && name === 'system') continue
    await p.setViewportSize({ width, height: width === 390 ? 844 : 960 })
    // Макеты клиентов и пустого дня нарисованы для исходного набора из шести визитов.
    // Реальные соседние даты проверяются отдельно в midnight.mjs.
    if (name === 'clients' || name === 'empty') {
      await p.route(
        '**/api/visits?*',
        async (route) => {
          const response = await route.fetch()
          const rows = await response.json()
          await route.fulfill({ response, json: rows.filter((v) => v.date === '2026-12-16') })
        },
        { times: 1 },
      )
    }
    await p.goto(base + (name === 'system' ? '/design/index.html' : '/'))
    await ready(p)
    if (action && action !== 'design') {
      await p.evaluate((a) => document.querySelector('[data-action="' + a + '"]').click(), action)
      if (name === 'visit' || name === 'new') await p.locator('dialog[open]').waitFor()
      if (name === 'empty') await p.locator('.bay.free').first().waitFor()
      if (action.startsWith('tab')) await p.locator('nav .current[data-action="' + action + '"]').waitFor()
    }
    await p.evaluate(async () => {
      await document.fonts.ready
      document.activeElement?.blur()
    })
    if (!['visit', 'new'].includes(name)) {
      const height = await p.evaluate(() => Math.max(innerHeight, document.body.scrollHeight))
      await p.setViewportSize({ width, height })
    }
    await p.evaluate(() => window.scrollTo(0, 0))
    const file = prefix + name + '-' + width + '.png'
    const ref = PNG.sync.read(fs.readFileSync('screens/' + file))
    const img = PNG.sync.read(await p.screenshot({ path: 'test-results/' + file }))
    let count = 0,
      x1 = width,
      y1 = ref.height,
      x2 = 0,
      y2 = 0,
      peak = 0
    for (let y = 0; y < ref.height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const delta = Math.max(
          Math.abs(ref.data[i] - img.data[i]),
          Math.abs(ref.data[i + 1] - img.data[i + 1]),
          Math.abs(ref.data[i + 2] - img.data[i + 2]),
        )
        peak = Math.max(peak, delta)
        if (delta) {
          count++
          x1 = Math.min(x1, x)
          y1 = Math.min(y1, y)
          x2 = Math.max(x2, x)
          y2 = Math.max(y2, y)
        }
      }
    console.log(file, ref.height, img.height, 'pixels', count, 'peak', peak, count ? [x1, y1, x2, y2] : '')
    // Учитываем только округление сглаживания на краях, максимум 0,01% кадра и 1/255 на канал.
    const roundingBudget = Math.ceil(ref.width * ref.height * 0.0001)
    if (count > roundingBudget || peak > 1 || img.height !== ref.height || img.width !== ref.width)
      failures.push(file)
  }
  await p.close()
}
try {
  for (const mode of ['light', 'dark']) for (const width of [1440, 390]) await compare(mode, width)
  assert.deepEqual(errors, [])
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}

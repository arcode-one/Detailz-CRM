import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const base = process.env.APP_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const errors = []
async function check(width, height, colorScheme, offline = false) {
  const page = await browser.newPage({
    locale: 'ru-RU',
    timezoneId: 'Asia/Yekaterinburg',
    viewport: { width, height },
    colorScheme,
    hasTouch: width < 521,
  })
  page.setDefaultTimeout(4500)
  await page.clock.setFixedTime(new Date('2026-12-16T12:15:00+05:00'))
  page.on('pageerror', (e) => {
    errors.push(String(e))
    console.error(e.message)
  })
  const act = (name) => page.locator(`[data-action="${name}"]`).first().click()
  const field = (name) => page.locator(`[name="${name}"]`)
  const calendar = page.locator('dialog.calendar[open]')
  const day = (value) => calendar.locator(`[data-day="${value}"]`)
  const clickDay = async (value) => {
    await day(value).click()
    await calendar.waitFor({ state: 'hidden' })
  }
  const open = async (action = 'date') => {
    await act(action)
    await calendar.waitFor()
    assert.equal(await page.locator('input[type=date]').count(), 0)
    assert.equal(await calendar.locator('[data-day]').count(), 42)
    assert.equal(await calendar.locator('[data-day]:focus').count(), 1)
    const fit = await calendar.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return (
        rect.left >= 0 &&
        rect.top >= 0 &&
        rect.right <= innerWidth + 1 &&
        rect.bottom <= innerHeight + 1 &&
        el.scrollWidth === el.clientWidth &&
        el.scrollHeight === el.clientHeight
      )
    })
    assert.ok(fit, `calendar outside ${width}×${height}`)
  }
  await page.goto(offline ? pathToFileURL('prototype.html').href : base)
  await page.locator('.pickdate').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await open()
  assert.equal(await calendar.locator('[data-day]').first().getAttribute('data-day'), '2026-11-30')
  assert.equal(await day('2026-12-16').getAttribute('aria-current'), 'date')
  await calendar.locator('.calArrow').last().click()
  assert.equal(await calendar.locator('.calTitle').innerText(), 'Январь 2027')
  await calendar.locator('.calArrow').first().click()
  await clickDay('2027-01-01')
  assert.match(await page.locator('.pickdate').innerText(), /01\.01\.2027/)
  await act('tab:3')
  await open()
  await calendar.locator('.calTitle').click()
  await calendar.locator('.calTitle').click()
  await calendar.getByRole('button', { name: 'Предыдущий период' }).click()
  await calendar.getByRole('button', { name: 'Следующий период' }).click()
  await calendar.getByRole('button', { name: '2028', exact: true }).click()
  await calendar.getByRole('button', { name: 'Февраль', exact: true }).click()
  await clickDay('2028-02-29')
  assert.match(await page.locator('.pickdate').innerText(), /29\.02\.2028/)
  await open()
  await page.keyboard.press('Shift+PageDown')
  assert.equal(await calendar.locator(':focus').getAttribute('data-day'), '2029-02-28')
  await page.keyboard.press('Escape')
  await calendar.waitFor({ state: 'hidden' })
  assert.match(await page.locator('.pickdate').innerText(), /29\.02\.2028/)
  await open()
  await calendar.getByRole('button', { name: 'Сегодня' }).click()
  await act('tab:0')
  await page.locator('.count').filter({ hasText: '6' }).waitFor()
  await act('new')
  for (const [name, text] of Object.entries({
    client: 'Тест Календаря',
    phone: '+7 (000) 000-00-98',
    model: 'BMW M4',
    plate: 'М 123 ОА 96',
  }))
    await field(name).fill(text)
  await open('form-date')
  await page.keyboard.press('Escape')
  await calendar.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#panel[open]').count(), 1)
  assert.equal(await page.locator('.calField:focus').count(), 1)
  await open('form-date')
  await page.mouse.click(2, 2)
  await calendar.waitFor({ state: 'hidden' })
  assert.equal(await field('date').inputValue(), '2026-12-16')
  await open('form-date')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await calendar.waitFor({ state: 'hidden' })
  assert.equal(await field('date').inputValue(), '2026-12-17')
  assert.equal(await page.locator('.calField').innerText(), '17.12.2026')
  assert.equal(await field('client').inputValue(), 'Тест Календаря')
  await field('start').fill('07:00')
  await page.locator('button[form]').click()
  const created = page.locator('.row.booking').filter({ hasText: '123 ОА' })
  await created.waitFor()
  const id = (await created.getAttribute('data-action')).split(':')[1]
  if (!offline) await page.reload()
  await act('view:' + id)
  await act('edit:' + id)
  await open('form-date')
  assert.equal(await day('2026-12-17').getAttribute('aria-pressed'), 'true')
  await clickDay('2026-12-18')
  await page.locator('button[form]').click()
  await page.locator('#panel[open]').waitFor({ state: 'hidden' })
  if (!offline) await page.reload()
  await page.locator('.pickdate').filter({ hasText: '18 декабря' }).waitFor()
  await created.waitFor()
  await act('tab:1')
  await act('client:' + id)
  await act('repeat:' + id)
  await open('form-date')
  await clickDay('2026-12-20')
  assert.equal(await field('client').inputValue(), 'Тест Календаря')
  await act('close')
  await act('tab:2')
  await act('service:3')
  await open('form-date')
  await clickDay('2026-12-21')
  assert.equal(await field('price').inputValue(), '24000')
  await page.close()
  console.log('Passed calendar', width, height, colorScheme, offline ? 'offline' : 'CRM')
}
try {
  await check(1440, 960, 'light')
  await check(390, 844, 'dark')
  await check(320, 568, 'light', true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

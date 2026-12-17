import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const base = process.env.APP_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const errors = []
async function check(width, height, colorScheme, offline = false) {
  const touch = width < 521
  const p = await browser.newPage({
    locale: 'ru-RU',
    timezoneId: 'Asia/Yekaterinburg',
    viewport: { width, height },
    colorScheme,
    hasTouch: touch,
    isMobile: touch,
  })
  p.setDefaultTimeout(4500)
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message)
  })
  await p.clock.setFixedTime(new Date('2026-12-16T12:15:00+05:00'))
  await p.goto(offline ? pathToFileURL('prototype.html').href : base)
  const combo = (name) => p.getByRole('combobox', { name, exact: true })
  const field = (name) => p.locator(`[name="${name}"]`)
  const click = (el) => (touch ? el.tap() : el.click())
  const menu = p.getByRole('listbox')
  const close = () => menu.waitFor({ state: 'hidden' })
  const choose = async (name) => {
    await click(menu.getByRole('option', { name, exact: true }))
    await close()
  }
  const open = async (name) => {
    const trigger = combo(name)
    await click(trigger)
    await menu.waitFor()
    await trigger.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((a) => a.finished))
    })
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
    assert.equal(await trigger.getAttribute('aria-controls'), await menu.getAttribute('id'))
    const fits = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return (
        r.left >= 0 &&
        r.top >= 0 &&
        r.right <= innerWidth + 1 &&
        r.bottom <= innerHeight + 1 &&
        el.clientHeight >= 36 &&
        el.scrollWidth === el.clientWidth
      )
    })
    assert.ok(fits, `${name} ${width}×${height}${offline ? ' offline' : ''}`)
    assert.ok(
      await trigger.evaluate(
        (el) =>
          parseFloat(getComputedStyle(el).outlineWidth) <= 1 && getComputedStyle(el).boxShadow === 'none',
      ),
    )
  }
  await open('Фильтр по посту')
  assert.equal(await menu.getByRole('option', { selected: true }).innerText(), 'Все посты')
  await choose('Пост 1')
  await p.locator('.count').filter({ hasText: '2' }).waitFor()
  await open('Фильтр по статусу')
  await choose('В работе')
  await p.locator('.count').filter({ hasText: '1' }).waitFor()
  await open('Фильтр по статусу')
  await p.keyboard.press('Home')
  await p.keyboard.press('Enter')
  await close()
  assert.equal(await p.locator('#statusFilter').innerText(), 'Все статусы')
  await open('Фильтр по посту')
  await p.mouse.click(1, 1)
  await close()
  assert.equal(await p.locator('#bayFilter').innerText(), 'Пост 1')
  await click(p.locator('[data-action="new"]').first())
  await p.locator('#bookingForm').waitFor()
  assert.equal(await p.locator('select,datalist,input[type=time]').count(), 0)
  await open('Услуга')
  await p.keyboard.press('Escape')
  await close()
  assert.equal(await p.locator('#panel[open]').count(), 1)
  await open('Услуга')
  await choose('Керамика кузова')
  assert.equal(await field('price').inputValue(), '24000')
  assert.equal(await field('end').inputValue(), '20:00')
  await open('Пост')
  await choose('Пост 3')
  assert.equal(await field('master').inputValue(), '2')
  await open('Мастер')
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('Enter')
  await close()
  assert.equal(await field('master').inputValue(), '1')
  await open('Начало')
  await choose('15:15')
  assert.equal(await field('end').inputValue(), '20:15')
  await open('Окончание')
  await choose('20:30')
  assert.equal(await field('end').inputValue(), '20:30')
  await click(field('start'))
  await p.keyboard.type('1617')
  assert.equal(await field('start').inputValue(), '16:17')
  assert.equal(await field('end').inputValue(), '21:17')
  await open('Автомобиль')
  await field('model').fill('aud')
  assert.equal(await menu.getByRole('option').count(), 1)
  await choose('Audi RS 6')
  assert.equal(await field('model').inputValue(), 'Audi RS 6')
  await field('model').fill('Test Car')
  await close()
  await field('client').fill('Тест списка')
  await field('phone').fill('+7 (000) 000-00-89')
  await field('plate').fill('А 000 АА 96')
  await click(p.locator('.calField'))
  await click(p.locator('[data-day="2026-12-24"]'))
  await click(p.locator('button[form]'))
  await p.locator('#panel[open]').waitFor({ state: 'hidden' })
  if (!offline) await p.reload()
  const row = p.locator('.booking.row').filter({ hasText: 'Test Car' })
  await row.waitFor()
  assert.match(await row.innerText(), /16:17/)
  await click(row)
  await click(p.locator('[data-action^="edit:"]'))
  assert.equal(await field('end').inputValue(), '21:17')
  assert.equal(await field('master').inputValue(), '1')
  assert.equal(await field('service').inputValue(), '3')
  assert.equal(await field('bay').inputValue(), '3')
  console.log('Passed dropdowns', width, height, colorScheme, offline ? 'offline' : 'CRM')
  await p.close()
}
try {
  await check(1440, 960, 'dark')
  await check(390, 844, 'light')
  await check(320, 568, 'dark', true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

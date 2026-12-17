import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const base = process.env.APP_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const widths = [
  320, 340, 360, 375, 390, 412, 480, 520, 600, 768, 840, 841, 920, 921, 1000, 1001, 1024, 1100, 1190, 1191,
  1280, 1366, 1440, 1920,
]
const problems = []
try {
  const p = await browser.newPage({ locale: 'ru-RU' })
  p.setDefaultTimeout(4500)
  await p.clock.setFixedTime(new Date('2026-12-16T12:15:00+05:00'))
  for (const route of ['/', '/clients', '/services', '/finance', '/?date=2027-09-30', '/design/index.html']) {
    await p.goto(base + route)
    await p.waitForSelector('header .brand')
    await p.evaluate(() => document.fonts.ready)
    await p.addStyleTag({
      content: '*, *::after,*::before{transition:none!important;animation:none!important}',
    })
    for (const width of widths) {
      await p.setViewportSize({ width, height: width <= 480 ? 740 : 960 })
      const list = await p.evaluate(() => {
        const errors = []
        if (document.documentElement.scrollWidth > innerWidth) errors.push('page')
        for (const e of document.querySelectorAll(
          'header .top,button,.bayHead,.bayTime,.profile,.filter,.heading,.dateNav,.booking,.plate,.vehicle,.info b,.fieldBox',
        )) {
          if (e.clientWidth > 0 && (e.scrollWidth - e.clientWidth > 2 || e.scrollHeight - e.clientHeight > 2))
            errors.push([e.className, e.innerText.slice(0, 20)])
        }
        const day = document.querySelector('.pickdate')
        if (
          day &&
          day.getBoundingClientRect().right > day.nextElementSibling.getBoundingClientRect().left + 1
        )
          errors.push('date')
        return errors
      })
      if (list.length) problems.push([route, width, list])
    }
  }
  console.log('Responsive:', widths.length, 'widths, issues', JSON.stringify(problems).slice(0, 1300))
  assert.equal(problems.length, 0)
} finally {
  await browser.close()
}

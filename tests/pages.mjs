import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import Fastify from 'fastify'
import serve from '@fastify/static'
import { chromium } from 'playwright-core'

const server = Fastify()
const prefix = '/Detailz-CRM/'
await server.register(serve, { root: resolve('dist-pages'), prefix })
const url = (await server.listen({ host: '127.0.0.1', port: 0 })) + prefix
process.env.APP_URL = url
process.env.TEST_PAGES = '1'
try {
  await import('./workflow.mjs')
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  try {
    const ctx = await browser.newContext({ timezoneId: 'Asia/Yekaterinburg' })
    ctx.setDefaultTimeout(5000)
    await ctx.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }))
    await ctx.clock.install({ time: new Date('2026-12-16T23:59:35+05:00') })
    const page = await ctx.newPage()
    const other = await ctx.newPage()
    const records = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('detailz.demo.v1')).rows)
    await Promise.all([page.goto(url), other.goto(url)])
    for (const p of [page, other]) await p.locator('.count').filter({ hasText: '6' }).waitFor()
    const rows = await records(page)
    assert.deepEqual(await records(other), rows)
    const next = rows.filter((v) => v.date === '2026-12-17')
    assert.ok(next.length >= 4 && next.length <= 7)
    await page.locator('[data-action="view:1"]').first().click()
    await page.locator('[data-action="pay:1"]').click()
    await page.locator('.paid').waitFor()
    await other.locator('[data-action="view:1"]').first().click()
    await other.locator('.paid').waitFor()
    await ctx.clock.fastForward(26_000)
    await page.locator('.pickdate').filter({ hasText: '17 декабря' }).waitFor()
    const rolled = await records(page)
    assert.deepEqual(
      rolled.filter((v) => v.date === '2026-12-17').map((v) => v.id),
      next.map((v) => v.id),
    )
    assert.equal(rolled.find((v) => v.id === 1).status, 1)
    assert.ok(rolled.some((v) => v.date === '2026-12-24'))
    assert.equal(new Set(rolled.map((v) => v.id)).size, rolled.length)
    await page.goto(url + '#/finance')
    await page.reload()
    await page.locator('.numbers').waitFor()
    assert.equal(await page.locator('.row.money').count(), next.length)
    console.log('Passed Pages reload, tabs, midnight and manual changes')
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}

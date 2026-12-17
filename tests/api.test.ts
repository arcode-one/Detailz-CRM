import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { connect } from '../server/database.js'
import { api } from '../server/api.js'
import { guests } from '../server/schema.js'
import { eq } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { clock, minutes, services, shiftDay, type Visit } from '../shared/model.js'

const connection = await connect(true)
const app = await api(connection.db)
const today = '2026-12-16'
const secrets: string[] = []
async function enter(cookie?: string, date = today) {
  const res = await app.inject({ url: '/api/visits?today=' + date, headers: { cookie: cookie || '' } })
  assert.equal(res.statusCode, 200)
  if (!cookie) secrets.push(res.cookies[0].value)
  return { cookie: cookie || 'detailz_guest=' + res.cookies[0].value, rows: res.json<Visit[]>() }
}
const send = (cookie: string, payload: object) =>
  app.inject({ method: 'POST', url: '/api/commands', headers: { cookie }, payload })
const draft = {
  date: today,
  bay: 1,
  master: 0,
  service: 2,
  start: '15:00',
  end: '16:30',
  price: 4500,
  client: 'Тестовый клиент',
  phone: '+7 (000) 000-00-09',
  plate: 'м 007 аа 196',
  model: 'BMW M4',
  note: '',
}
after(async () => {
  await app.close()
  for (const s of secrets)
    await connection.db.delete(guests).where(eq(guests.id, createHash('sha256').update(s).digest('hex')))
  await connection.close()
})
test('Каждый гость получает собственное демо. Подмена идентификатора не меняет чужую запись', async () => {
  const a = await enter(),
    b = await enter()
  assert.equal(a.rows.filter((v) => v.date === today).length, 6)
  assert.notEqual(a.cookie, b.cookie)
  const pay = { kind: 'payment', id: 1, version: a.rows[0].version, paid: true }
  assert.equal((await send('', pay)).statusCode, 401)
  assert.equal((await send(b.cookie, pay)).statusCode, 409)
  assert.equal((await send(a.cookie, pay)).statusCode, 200)
  assert.equal((await enter(a.cookie)).rows[0].paid, true)
  assert.equal((await enter(b.cookie)).rows[0].paid, false)
  assert.equal((await send(a.cookie, pay)).statusCode, 409)
  assert.equal((await send(a.cookie, { kind: 'reset', date: today })).json()[0].paid, false)
  assert.equal((await send(a.cookie, pay)).statusCode, 409)
})
test('Две недели визитов с реальными интервалами, ценами и разными клиентами', async () => {
  const { cookie, rows } = await enter()
  assert.deepEqual((await enter(cookie)).rows, rows)
  assert.equal(new Set(rows.map((v) => v.date)).size, 15)
  assert.equal(new Set(rows.map((v) => v.id)).size, rows.length)
  const schedules = new Set<string>()
  for (let i = -7; i <= 7; i++) {
    const group = rows.filter((v) => v.date === shiftDay(today, i))
    assert.ok(group.length >= 4 && group.length <= 7)
    assert.equal(new Set(group.map((v) => v.phone)).size, group.length)
    schedules.add(group.map((v) => v.start + v.service + v.bay).join(' '))
    for (const v of group) {
      const service = services[v.service]
      assert.equal(v.price, service.price)
      assert.equal(v.end, clock(minutes(v.start) + service.duration))
      assert.ok(v.start >= '09:00' && v.end <= '20:00')
      if (i < 0) assert.ok(v.status === 3 && v.paid)
      if (i > 0) assert.ok(v.status === 0 && !v.paid)
      assert.equal(
        group.some(
          (o) =>
            o.id !== v.id && (o.master === v.master || o.bay === v.bay) && o.start < v.end && v.start < o.end,
        ),
        false,
      )
      assert.ok(!('autoDemo' in v))
    }
  }
  assert.equal(schedules.size, 15)
})
test('Смена дня в пяти вкладках сохраняет брони и ручные изменения без дублей', async () => {
  const { cookie, rows } = await enter()
  const manual = (await send(cookie, { kind: 'payment', id: 1, version: rows[0].version, paid: true })).json<
    Visit[]
  >()
  const tomorrow = '2026-12-17'
  const planned = manual.filter((v) => v.date === tomorrow)
  const edited = (
    await send(cookie, {
      kind: 'edit',
      id: planned[0].id,
      version: planned[0].version,
      values: { ...draft, date: tomorrow, start: '07:00', end: '08:30' },
    })
  ).json<Visit[]>()
  const pages = await Promise.all(Array.from({ length: 5 }, () => enter(cookie, tomorrow)))
  const all = pages[0].rows
  for (const p of pages) assert.deepEqual(p.rows, all)
  assert.deepEqual(all[0], manual[0])
  assert.deepEqual(
    all.find((v) => v.id === planned[0].id),
    edited.find((v) => v.id === planned[0].id),
  )
  assert.ok(all.slice(1, 6).every((v) => v.paid && v.status === 3))
  assert.deepEqual(
    all.filter((v) => v.date === tomorrow).map((v) => v.id),
    planned.map((v) => v.id),
  )
  assert.ok(all.filter((v) => v.date === tomorrow).some((v) => v.status > 0))
  const newDay = all.filter((v) => v.date === '2026-12-24')
  assert.ok(newDay.length >= 4 && newDay.length <= 7)
  assert.equal(all.length, rows.length + newDay.length)
  const updated = await send(cookie, {
    kind: 'create',
    values: { ...draft, date: tomorrow, start: '20:15', end: '21:45' },
  })
  assert.equal(updated.statusCode, 200)
  assert.equal(updated.json<Visit[]>().at(-1)?.id, all.length + 1)
  assert.deepEqual((await enter(cookie, tomorrow)).rows, updated.json())
  const reset = await send(cookie, { kind: 'reset', date: tomorrow })
  assert.equal(new Set(reset.json<Visit[]>().map((v) => v.date)).size, 15)
  assert.deepEqual((await enter(cookie, tomorrow)).rows, reset.json())
})
test('Запланированный заранее день пропускается даже после переноса единственной записи', async () => {
  const { cookie } = await enter()
  const date = '2026-12-24'
  const create = await send(cookie, { kind: 'create', values: { ...draft, date } })
  const booked = create.json<Visit[]>().at(-1)!
  const next = await enter(cookie, '2026-12-17')
  assert.deepEqual(
    next.rows.filter((v) => v.date === date),
    [booked],
  )
  const move = await send(cookie, {
    kind: 'edit',
    id: booked.id,
    version: booked.version,
    values: { ...draft, date: '2027-01-19' },
  })
  assert.equal(move.statusCode, 200)
  const later = await enter(cookie, date)
  assert.equal(later.rows.filter((v) => v.date === date).length, 0)
  assert.deepEqual((await enter(cookie, '2026-12-18')).rows, later.rows)
  assert.equal(later.rows.filter((v) => v.date === '2026-12-31').length >= 4, true)
})
test('Пересечение по посту или мастеру и два одновременных запроса', async () => {
  const { cookie, rows: original } = await enter()
  const create = (d: object) => send(cookie, { kind: 'create', values: { ...draft, ...d } })
  for (const d of [
    { price: -1 },
    { end: '12:00' },
    { date: '2026-02-31' },
    { plate: '  ' },
    { phone: '12345' },
    { status: 2 },
    { master: 3 },
  ]) {
    assert.equal((await create(d)).statusCode, 400)
  }
  assert.match((await create({ start: '12:30', master: 2 })).json().message, /Пост 1/)
  assert.match((await create({ start: '12:30', bay: 3 })).json().message, /Мастер Артём/)
  const results = await Promise.all([create({}), create({})])
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409])
  const rows = (await enter(cookie)).rows
  assert.equal(rows.length, original.length + 1)
  const created = rows.at(-1)!
  assert.equal(created.plate, 'М 007 АА 196')
  assert.equal(
    (
      await send(cookie, {
        kind: 'edit',
        id: created.id,
        version: created.version,
        values: { ...draft, price: 0 },
      })
    )
      .json()
      .at(-1).price,
    0,
  )
})
test('Занятый пост, оплата перед выдачей и переходы статусов', async () => {
  const { cookie, rows } = await enter()
  const step = (v: Visit) => send(cookie, { kind: 'advance', id: v.id, version: v.version })
  assert.equal((await step(rows[4])).statusCode, 409)
  const ready = (await step(rows[0])).json()[0]
  assert.equal(ready.status, 2)
  assert.equal((await step(ready)).statusCode, 409)
  const paid = (await send(cookie, { kind: 'payment', id: 1, version: ready.version, paid: true })).json()[0]
  assert.equal((await step(paid)).json()[0].status, 3)
  assert.equal((await step(rows[4])).json()[4].status, 1)
})

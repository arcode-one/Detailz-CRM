import { arrivalChanges, checkCreate, Problem, visitChange, visitLimit } from '../shared/rules.js'
import { and, eq, gt, lt, ne, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import type { Command, Visit } from '../shared/model.js'
import { visits, guests } from './schema.js'
import type { Database } from './database.js'
import { demoWindow, throughDay } from '../shared/demo.js'

const expired = () => new Problem('Сессия истекла. Обнови страницу, чтобы снова открыть демо.', 401)
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
async function lockGuest(tx: Transaction, guestId: string) {
  const [guest] = await tx
    .select()
    .from(guests)
    .where(and(eq(guests.id, guestId), gt(guests.expiresAt, new Date())))
    .for('update')
  return guest
}

// Все операции с расписанием выполняются под блокировкой строки гостя.
export async function fillSchedule(
  tx: Transaction,
  guestId: string,
  today: string,
  nextId = 1,
  through: string | null = null,
  current: Visit[] = [],
) {
  const examples = demoWindow(today, guestId, current, through, visitLimit - current.length)
  if (examples.length) {
    await tx
      .insert(visits)
      .values(examples.map((v, i) => ({ ...v, guestId, id: nextId + i, autoDemo: true })))
  }
  await tx
    .update(guests)
    .set({
      lastDemoDay: today,
      demoThrough: throughDay(today),
      nextId: nextId + examples.length,
    })
    .where(eq(guests.id, guestId))

  // У старых записей и любых визитов, изменённых вручную, autoDemo выключен.
  const automatic = and(eq(visits.guestId, guestId), eq(visits.autoDemo, true))
  await tx
    .update(visits)
    .set({ status: 3, paid: true, version: sql`gen_random_uuid()` })
    .where(and(automatic, lt(visits.date, today), ne(visits.status, 3)))

  const arrivals = await tx
    .select()
    .from(visits)
    .where(and(eq(visits.guestId, guestId), eq(visits.date, today)))
    .orderBy(visits.start, visits.id)
  for (const { id, status, paid } of arrivalChanges(arrivals)) {
    await tx
      .update(visits)
      .set({ status, paid, version: randomUUID() })
      .where(and(automatic, eq(visits.id, id)))
  }
  return listVisits(tx, guestId)
}
export async function loadDay(db: Database, guestId: string, today: string) {
  return db.transaction(async (tx) => {
    const guest = await lockGuest(tx, guestId)
    if (!guest) return null
    const current = await listVisits(tx, guestId)
    if (guest.demoThrough && guest.lastDemoDay && guest.lastDemoDay >= today) return current
    return fillSchedule(tx, guestId, today, guest.nextId, guest.demoThrough, current)
  })
}
export async function listVisits(db: Database | Transaction, guestId: string): Promise<Visit[]> {
  const rows = await db.select().from(visits).where(eq(visits.guestId, guestId)).orderBy(visits.id)
  return rows.map(({ guestId: _, autoDemo: _demo, ...visit }) => visit)
}
export async function run(db: Database, guestId: string, cmd: Command) {
  return db.transaction(async (tx) => {
    // Один писатель на гостя. Проверка интервалов и сохранение выполняются под одной блокировкой.
    const guest = await lockGuest(tx, guestId)
    if (!guest) throw expired()
    if (cmd.kind === 'reset') {
      await tx.delete(visits).where(eq(visits.guestId, guestId))
      return fillSchedule(tx, guestId, cmd.date)
    } else {
      const current = await listVisits(tx, guestId)
      if (cmd.kind === 'create') {
        checkCreate(cmd.values, current)
        await tx.insert(visits).values({ ...cmd.values, id: guest.nextId, guestId })
        await tx
          .update(guests)
          .set({ nextId: guest.nextId + 1 })
          .where(eq(guests.id, guestId))
      } else {
        const change = visitChange(cmd, current)
        await tx
          .update(visits)
          .set({ ...change, autoDemo: false, version: randomUUID() })
          .where(and(eq(visits.guestId, guestId), eq(visits.id, cmd.id)))
      }
    }
    return listVisits(tx, guestId)
  })
}

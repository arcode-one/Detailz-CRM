import { z } from 'zod'
import { and, eq, gt, lt, ne, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { masters, maxDay, minDay, services, type Command, type Draft, type Visit } from '../shared/model.js'
import { visits, guests } from './schema.js'
import type { Database } from './database.js'
import { demoWindow, throughDay } from '../shared/demo.js'

export const daySchema = z.iso
  .date()
  .min(10)
  .refine((v) => v >= minDay && v <= maxDay)
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const label = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\x00-\x1f]+$/)
const draft = z.strictObject({
  client: label(48),
  model: label(32),
  plate: label(14).toUpperCase().max(14),
  phone: label(22)
    .regex(/^\+?[\d\s()\-]+$/)
    .refine((v) => v.replace(/\D/g, '').length >= 6),
  date: daySchema,
  start: time,
  end: time,
  bay: z.int().min(1).max(3),
  master: z.int().min(0).lt(masters.length),
  service: z.int().min(0).lt(services.length),
  price: z.int().min(0).max(9999999),
  note: z
    .string()
    .trim()
    .max(300)
    .refine((s) => !s.includes('\0')),
})
const target = { id: z.int().positive(), version: z.uuid() }
export const commandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('create'), values: draft }),
  z.strictObject({ kind: z.literal('edit'), ...target, values: draft }),
  z.strictObject({ kind: z.literal('payment'), ...target, paid: z.boolean() }),
  z.strictObject({ kind: z.literal('advance'), ...target }),
  z.strictObject({ kind: z.literal('reset'), date: daySchema }),
])
export class Problem extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message)
  }
}
const expired = () => new Problem('Сессия истекла. Обнови страницу, чтобы снова открыть демо.', 401)
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
const visitLimit = 500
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
  for (const bay of [1, 2, 3]) {
    const first = arrivals.find((v) => v.bay === bay)
    if (!first?.autoDemo || first.status !== 0) continue
    if (
      arrivals.some(
        (v) =>
          (v.bay === bay && (v.status === 1 || v.status === 2)) ||
          (v.master === first.master && v.status === 1),
      )
    )
      continue
    const ready = first.end <= '12:15'
    await tx
      .update(visits)
      .set({ status: ready ? 2 : 1, paid: ready, version: randomUUID() })
      .where(and(automatic, eq(visits.id, first.id)))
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
function checkSchedule(values: Draft, others: Visit[]) {
  if (values.start >= values.end) throw new Problem('Укажи окончание позже начала в пределах дня.', 400)
  const busy = others.find(
    (r) =>
      r.date === values.date &&
      (r.bay === values.bay || r.master === values.master) &&
      r.start < values.end &&
      r.end > values.start,
  )
  if (busy) {
    const who = busy.bay === values.bay ? 'Пост ' + busy.bay : 'Мастер ' + masters[busy.master]
    throw new Problem(who + ' занят с ' + busy.start + ' до ' + busy.end + '. Выбери другое время.')
  }
}
function checkActive(values: Draft, status: number, others: Visit[]) {
  const busy = others.find(
    (v) =>
      v.date === values.date &&
      ((v.bay === values.bay && (v.status === 1 || v.status === 2)) ||
        (status === 1 && v.master === values.master && v.status === 1)),
  )
  if (busy)
    throw new Problem(
      'Сначала освободи ' +
        (busy.bay === values.bay ? 'пост' : 'мастера') +
        '. Сейчас там ' +
        busy.model +
        '.',
    )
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
        checkSchedule(cmd.values, current)
        if (current.length >= visitLimit)
          throw new Problem('В демо можно создать до ' + visitLimit + ' записей. Сброс доступен в профиле.')
        await tx.insert(visits).values({ ...cmd.values, id: guest.nextId, guestId })
        await tx
          .update(guests)
          .set({ nextId: guest.nextId + 1 })
          .where(eq(guests.id, guestId))
      } else {
        const old = current.find((v) => v.id === cmd.id)
        if (!old || old.version !== cmd.version)
          throw new Problem('Запись уже изменилась. Открой её заново и проверь данные.')
        const others = current.filter((v) => v.id !== cmd.id)
        let change: Partial<Visit>
        if (cmd.kind === 'edit') {
          checkSchedule(cmd.values, others)
          if (old.status === 1 || old.status === 2) checkActive(cmd.values, old.status, others)
          change = cmd.values
        } else if (cmd.kind === 'payment') {
          if (old.status === 3 && !cmd.paid) throw new Problem('Машина уже выдана. Отменить оплату нельзя.')
          change = { paid: cmd.paid }
        } else {
          if (old.status === 3) throw new Problem('Машина уже выдана.')
          if (old.status === 0) checkActive(old, 1, others)
          if (old.status === 2 && !old.paid) throw new Problem('Сначала отметь оплату в карточке.')
          change = { status: old.status + 1 }
        }
        await tx
          .update(visits)
          .set({ ...change, autoDemo: false, version: randomUUID() })
          .where(and(eq(visits.guestId, guestId), eq(visits.id, old.id)))
      }
    }
    return listVisits(tx, guestId)
  })
}

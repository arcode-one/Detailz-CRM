import { z } from 'zod'
import { masters, maxDay, minDay, services, type Command, type Draft, type Visit } from './model.js'
export const visitLimit = 500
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

export function checkCreate(values: Draft, current: Visit[]) {
  checkSchedule(values, current)
  if (current.length >= visitLimit)
    throw new Problem('В демо можно создать до ' + visitLimit + ' записей. Сброс доступен в профиле.')
}
export function visitChange(cmd: Exclude<Command, { kind: 'create' | 'reset' }>, current: Visit[]) {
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

  return change
}
export function arrivalChanges(arrivals: (Visit & { autoDemo: boolean })[]) {
  const changes = []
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

    changes.push({ id: first.id, status: ready ? 2 : 1, paid: ready })
  }
  return changes
}

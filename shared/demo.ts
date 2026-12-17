import { cars, clock, services, minDay, maxDay, shiftDay, two, type Draft } from './model.js'

export const radius = 7
type Example = Draft & { status: number; paid: boolean }

const samples = [
  [
    'М 004 АА 196',
    'Илья Волков',
    1,
    '09:00',
    '13:00',
    1,
    'Особое внимание правой двери. Перед выдачей позвонить.',
  ],
  ['А 717 МР 66', 'Анна Крылова', 2, '10:00', '13:30', 1, ''],
  ['О 006 ТС 196', 'Денис Климов', 3, '10:30', '12:00', 2, 'Ключи на стойке.'],
  ['Р 911 КЕ 96', 'Михаил Орлов', 3, '13:00', '18:00', 0, ''],
  ['Е 290 ВК 66', 'Ольга Соколова', 1, '14:00', '15:00', 0, ''],
  ['У 600 ОМ 196', 'Алексей Белов', 2, '15:30', '17:30', 0, ''],
] as const
function openingDay(date: string): Example[] {
  return samples.map(([plate, client, bay, start, end, status, note], i) => ({
    model: cars[i],
    plate,
    client,
    bay,
    master: bay - 1,
    start,
    end,
    service: i,
    price: services[i].price,
    status,
    note,
    date,
    phone: '+7 (000) 000-00-0' + (i + 1),
    paid: i === 2,
  }))
}

// У каждого гостя своя последовательность. Дата не меняет расписание при повторном открытии.
function randomFor(key: string) {
  let value = 2166136261
  for (const char of key) value = Math.imul(value ^ char.charCodeAt(0), 16777619)
  return (size: number) => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return Math.floor((value / 4294967296) * size)
  }
}

const names = [
  'Андрей',
  'Никита',
  'Иван',
  'Сергей',
  'Роман',
  'Антон',
  'Вадим',
  'Кирилл',
  'Юлия',
  'Марина',
  'Ирина',
  'Вера',
  'Алина',
  'Елена',
  'Дарья',
  'Софья',
]
const surnames = [
  'Громов',
  'Демидов',
  'Макаров',
  'Титов',
  'Кузнецов',
  'Смирнов',
  'Новиков',
  'Фёдоров',
  'Котов',
  'Морозов',
  'Никитин',
  'Быков',
  'Павлов',
  'Попов',
  'Лебедев',
  'Фомин',
  'Борисов',
]
const letters = 'АВЕКМНОРСТУХ'
const notes = [
  'Проверить царапину на заднем крыле.',
  'Особое внимание водительскому креслу.',
  'Без ароматизатора в салоне.',
  'Согласовать уход за покрытием при выдаче.',
  'Обработать также боковые зеркала.',
  'Проверить края плёнки на фарах.',
]
function customer(n: number) {
  const first = (n * 11) % names.length
  const surname = surnames[n % surnames.length] + (first >= 8 ? 'а' : '')
  const plate =
    letters[n % 12] +
    ' ' +
    String(100 + ((n * 137) % 900)) +
    ' ' +
    letters[(n * 5) % 12] +
    letters[(n + 7) % 12] +
    ' ' +
    [66, 96, 196][n % 3]
  return {
    client: names[first] + ' ' + surname,
    model: cars[n % cars.length],
    plate,
    phone: '+7 (000) 000-01-' + two(n + 1),
  }
}

function randomDay(date: string, seed: string): Example[] {
  const random = randomFor(seed + date)
  const weekday = new Date(date).getUTCDay()
  // У постоянных клиентов сохраняются телефон, автомобиль и госномер.
  const clients = Array.from({ length: 12 }, (_, i) => weekday * 12 + i)
  const rows: Example[] = []
  const count = 4 + random(4)
  const next = [0, 1, 2].map(() => 9 * 60 + random(5) * 15)
  for (let i = 0; i < count; i++) {
    // В первую смену задействованы все посты. Между машинами оставляем перерыв.
    const available = next.map((_, j) => j).filter((j) => next[j] <= 19 * 60)
    if (!available.length) break
    const bay = i < 3 ? i : available[random(available.length)]
    const start = next[bay]
    const choices = services.map((_, j) => j).filter((j) => start + services[j].duration <= 20 * 60)
    const leastUsed = Math.min(...choices.map((j) => rows.filter((v) => v.service === j).length))
    const variety = choices.filter((j) => rows.filter((v) => v.service === j).length === leastUsed)
    const service = variety[random(variety.length)]
    const end = start + services[service].duration
    const unused = clients.filter((n) => !rows.some((v) => v.model === cars[n % cars.length]))
    const pool = unused.length ? unused : clients
    const customerId = pool[random(pool.length)]
    clients.splice(clients.indexOf(customerId), 1)
    rows.push({
      ...customer(customerId),
      date,
      bay: bay + 1,
      master: bay,
      start: clock(start),
      end: clock(end),
      service,
      price: services[service].price,
      note: random(4) === 0 ? notes[service] : '',
      status: 0,
      paid: false,
    })
    next[bay] = end + 15 + random(4) * 15
  }
  return rows.sort((a, b) => a.start.localeCompare(b.start))
}

export function throughDay(today: string) {
  const last = shiftDay(today, radius)
  return last > maxDay ? maxDay : last
}

export function demoWindow(
  today: string,
  seed: string,
  existing: { date: string }[] = [],
  through: string | null = null,
  remaining = 500,
) {
  const occupied = new Set(existing.map((v) => v.date))
  const result: Example[] = []
  const offsets = [0, ...Array.from({ length: radius }, (_, i) => [i + 1, -i - 1]).flat()]
  for (const offset of offsets) {
    const date = shiftDay(today, offset)
    if (date < minDay || date > maxDay || (through && date <= through) || occupied.has(date)) continue
    const day = offset === 0 && !through ? openingDay(date) : randomDay(date, seed)
    if (result.length + day.length > remaining) continue
    if (offset < 0)
      for (const visit of day) {
        visit.status = 3
        visit.paid = true
      }
    result.push(...day)
  }
  return result
}

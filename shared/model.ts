export const masters = ['Артём', 'Максим', 'Данил']
export const cars = [
  'BMW M4',
  'Mercedes-Benz GLE',
  'Audi RS 6',
  'Porsche 911',
  'Range Rover Sport',
  'Lexus LX 600',
]
export const states = ['Ожидает', 'В работе', 'Готово', 'Выдано']
export const services = [
  {
    name: 'Полировка кузова',
    description: 'Восстановительная полировка в два этапа',
    price: 18000,
    duration: 240,
    icon: 'Sparkles',
  },
  {
    name: 'Химчистка салона',
    description: 'Сиденья, потолок, пол и пластик',
    price: 12500,
    duration: 210,
    icon: 'Brush',
  },
  {
    name: 'Детейлинг-мойка',
    description: 'Кузов, диски и уборка салона',
    price: 4500,
    duration: 90,
    icon: 'Droplets',
  },
  {
    name: 'Керамика кузова',
    description: 'Нанесение защитного покрытия',
    price: 24000,
    duration: 300,
    icon: 'ShieldCheck',
  },
  { name: 'Антидождь', description: 'Обработка всех стёкол', price: 3500, duration: 60, icon: 'Wind' },
  {
    name: 'Защитная плёнка',
    description: 'Оклейка фар прозрачной плёнкой',
    price: 6500,
    duration: 120,
    icon: 'Layers3',
  },
] as const

export interface Draft {
  client: string
  phone: string
  model: string
  plate: string
  date: string
  start: string
  end: string
  bay: number
  master: number
  service: number
  price: number
  note: string
}
export interface Visit extends Draft {
  id: number
  version: string
  status: number
  paid: boolean
}
export type Command =
  | { kind: 'create'; values: Draft }
  | { kind: 'edit'; id: number; version: string; values: Draft }
  | { kind: 'advance'; id: number; version: string }
  | { kind: 'payment'; id: number; version: string; paid: boolean }
  | { kind: 'reset'; date: string }
export const phoneKey = (phone: string) => phone.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7')
export const amount = (n: number) => n.toLocaleString('ru-RU') + ' руб.'
export const two = (n: number) => String(n).padStart(2, '0')
export const minDay = '1900-01-01'
export const maxDay = '2100-12-31'
export const localDay = (now = new Date()) =>
  `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
export const shiftDay = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const dateLong = (day: string) =>
  new Date(day + 'T12:00')
    .toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: day.slice(0, 4) === localDay().slice(0, 4) ? undefined : 'numeric',
    })
    .replace(' г.', '')
export function dateLabel(day: string) {
  const date = new Date(day + 'T12:00')
  const name = day.slice(0, 4) === localDay().slice(0, 4) ? dateLong(day) : date.toLocaleDateString('ru-RU')
  return name + ', ' + date.toLocaleDateString('ru-RU', { weekday: 'short' })
}
export const clock = (minutes: number) => two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
export const duration = (n: number) =>
  [n >= 60 ? Math.floor(n / 60) + ' ч' : '', n % 60 ? (n % 60) + ' мин' : ''].join(' ').trim()
export const byTime = (a: Visit, b: Visit) =>
  (a.date + a.start).localeCompare(b.date + b.start) || a.id - b.id
export function suggested(
  visits: Visit[],
  day: string,
  bay: number,
  master: number,
  length: number,
  today = localDay(),
) {
  const busy = visits.filter((v) => v.date === day && (v.bay === bay || v.master === master)).sort(byTime)
  let time = day === today ? 12 * 60 + 15 : 9 * 60
  for (const v of busy) {
    if (v.bay === bay && v.status === 2) time = Math.max(time, minutes(v.end) + 30)
    if (time + length <= minutes(v.start)) break
    time = Math.max(time, minutes(v.end))
  }
  return time + length < 1440 ? time : 9 * 60
}

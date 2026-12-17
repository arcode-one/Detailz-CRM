import { demoWindow, throughDay } from '../shared/demo'
import { byTime, type Command, type Visit } from '../shared/model'
import { arrivalChanges, checkCreate, commandSchema, Problem, visitChange, visitLimit } from '../shared/rules'

const key = 'detailz.demo.v1'
const lifetime = 30 * 24 * 60 * 60 * 1000
type Entry = Visit & { autoDemo: boolean }
interface Schedule {
  seed: string
  expires: number
  lastDay: string
  through: string | null
  rows: Entry[]
}

// randomUUID доступен только в защищённом контексте. Для HTTP используем те же 122 случайных бита.
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

function fresh(): Schedule {
  return { seed: uuid(), expires: Date.now() + lifetime, lastDay: '', through: null, rows: [] }
}

function fill(state: Schedule, today: string) {
  const rows = state.rows
  const samples = demoWindow(today, state.seed, rows, state.through, visitLimit - rows.length)
  for (const v of samples) {
    rows.push({ ...v, id: rows.length + 1, autoDemo: true, version: uuid() })
  }
  for (const v of rows) {
    if (v.autoDemo && v.date < today && v.status !== 3) {
      Object.assign(v, { status: 3, paid: true, version: uuid() })
    }
  }
  const arrivals = rows.filter((v) => v.date === today).sort(byTime)
  for (const change of arrivalChanges(arrivals)) {
    Object.assign(rows[change.id - 1], change, { version: uuid() })
  }
  state.lastDay = today
  state.through = throughDay(today)
}

function update(rows: Entry[], command: Exclude<Command, { kind: 'reset' }>) {
  if (command.kind === 'create') {
    checkCreate(command.values, rows)
    rows.push({
      ...command.values,
      id: rows.length + 1,
      version: uuid(),
      status: 0,
      paid: false,
      autoDemo: false,
    })
  } else {
    const change = visitChange(command, rows)
    Object.assign(rows[command.id - 1], change, { autoDemo: false, version: uuid() })
  }
}

export async function browserVisits(today: string, command?: Command): Promise<Visit[]> {
  const parsed = command && commandSchema.safeParse(command)
  if (parsed && !parsed.success) throw new Problem('Проверь данные записи, номер телефона и время.', 400)
  const cmd = parsed?.data
  function transaction() {
    const raw = localStorage.getItem(key)
    const saved: Schedule | null = raw && cmd?.kind !== 'reset' ? JSON.parse(raw) : null
    const state = saved && saved.expires > Date.now() ? saved : fresh()
    const newDay = state.lastDay < today
    if (newDay) fill(state, today)
    if (cmd && cmd.kind !== 'reset') update(state.rows, cmd)
    if (cmd || newDay) localStorage.setItem(key, JSON.stringify(state))
    return state.rows
  }
  try {
    // Вторая вкладка проверяет версию записи после сохранения в первой.
    return await (navigator.locks ? navigator.locks.request(key, transaction) : transaction())
  } catch (error) {
    if (error instanceof DOMException)
      throw new Error('Проверь, разрешено ли браузеру сохранять данные сайта.')
    throw error
  }
}

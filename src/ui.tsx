import { useSyncExternalStore } from 'react'
import {
  CalendarDays,
  UsersRound,
  Sparkles,
  Wallet,
  Search,
  Moon,
  Sun,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  SlidersHorizontal,
  Plus,
  X,
  Pencil,
  Check,
  Circle,
  CircleCheck,
  CheckCheck,
  Calendar,
  Clock3,
  CarFront,
  Brush,
  Droplets,
  ShieldCheck,
  Wind,
  Layers3,
  RotateCcw,
} from 'lucide-react'
import { cars, states, type Visit } from '../shared/model'
const icons = {
  CalendarDays,
  UsersRound,
  Sparkles,
  Wallet,
  Search,
  Moon,
  Sun,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  SlidersHorizontal,
  Plus,
  X,
  Pencil,
  Check,
  Circle,
  CircleCheck,
  CheckCheck,
  Calendar,
  Clock3,
  CarFront,
  Brush,
  Droplets,
  ShieldCheck,
  Wind,
  Layers3,
  RotateCcw,
}
export type SymbolName = keyof typeof icons
export type Panel =
  | { kind: 'visit' | 'client'; id: number }
  | { kind: 'form'; bay?: number; service?: number; visit?: Visit; from?: Visit }
  | { kind: 'search' | 'account' }
export type Open = (panel: Panel | null) => void
export function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  const Glyph = icons[name]
  return (
    <Glyph
      data-lucide={name}
      aria-hidden="true"
      size={size}
      strokeWidth={1.8}
      fill={name === 'Circle' ? 'currentColor' : 'none'}
    />
  )
}
function listen(fn: () => void) {
  document.addEventListener('themechange', fn)
  return () => document.removeEventListener('themechange', fn)
}
export function ThemeToggle() {
  const dark = useSyncExternalStore(listen, () => document.documentElement.dataset.theme === 'dark')
  return (
    <button
      data-react
      type="button"
      className="square themeToggle"
      aria-label="Тёмная тема"
      aria-pressed={dark}
      title={dark ? 'Включить светлую тему' : 'Включить тёмную тему'}
    >
      <Icon name={dark ? 'Sun' : 'Moon'} size={21} />
    </button>
  )
}
export function Badge({ status }: { status: number }) {
  return (
    <span className={'badge s' + status}>
      {status === 3 ? <Icon name="CheckCheck" size={14} /> : <Icon name="Circle" size={8} />}
      {states[status]}
    </span>
  )
}
export function Car({ model }: { model: string }) {
  const i = cars.findIndex((c) => c.toLowerCase() === model.toLowerCase())
  return i < 0 ? (
    <span className="car unknown">
      <Icon name="CarFront" size={60} />
    </span>
  ) : (
    <span
      className={'car car' + i}
      role="img"
      aria-label={model}
      style={{ backgroundPosition: `${(i % 2) * 100}% ${Math.floor(i / 2) * 50}%` }}
    />
  )
}
export function Plate({ value }: { value: string }) {
  const m = value.match(/^(.+)\s(\d{2,3})$/)
  return (
    <span className="plate">
      {m ? (
        <>
          {m[1]}
          <small>{m[2]}</small>
        </>
      ) : (
        value
      )}
    </span>
  )
}
export function Stripes() {
  return (
    <svg className="stripes" viewBox="0 0 300 200" fill="none" preserveAspectRatio="none" aria-hidden="true">
      <path d="M142 0h62L67 200H5z" fill="#ffffff" fillOpacity=".29" />
      <path d="M219 0h100L182 200H82z" fill="#ffffff" fillOpacity=".52" />
    </svg>
  )
}
export function NewButton({ open }: { open: Open }) {
  return (
    <button
      type="button"
      className="btn primary add"
      data-action="new"
      onClick={() => open({ kind: 'form' })}
    >
      <Icon name="Plus" size={21} />
      <span>Новая запись</span>
    </button>
  )
}

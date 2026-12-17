import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { localDay, maxDay, minDay, shiftDay } from '../shared/model'
import { Icon } from './ui'

const months = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const label = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full', timeZone: 'UTC' })
const minYear = Number(minDay.slice(0, 4))
const maxYear = Number(maxDay.slice(0, 4))
const clamp = (day: string) => (day < minDay ? minDay : day > maxDay ? maxDay : day)
const mondayIndex = (day: string) => (new Date(day).getUTCDay() + 6) % 7
const makeDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
function moveMonth(day: string, offset: number) {
  const date = new Date(day)
  const y = date.getUTCFullYear(),
    m = date.getUTCMonth() + offset
  // При листании с 31-го числа останавливаемся на последнем дне короткого месяца.
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return clamp(makeDay(y, m, Math.min(date.getUTCDate(), last)))
}

type Mode = 'days' | 'months' | 'years'
type CalendarProps = {
  anchor: HTMLElement
  value: string
  today: string
  finish: (day?: string) => void
}

export function Calendar({ anchor, value, today, finish }: CalendarProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [cursor, setCursor] = useState(value)
  const [mode, setMode] = useState<Mode>('days')
  const focusGrid = useRef(true)
  const date = new Date(cursor)
  const month = date.getUTCMonth(),
    year = date.getUTCFullYear()
  const rangeStart = year - ((year - minYear) % 12)
  const first = makeDay(year, month, 1)
  const gridStart = shiftDay(first, -mondayIndex(first))
  const title =
    mode === 'days'
      ? months[month] + ' ' + year
      : mode === 'months'
        ? String(year)
        : rangeStart + ' – ' + Math.min(maxYear, rangeStart + 11)
  const step = mode === 'days' ? 1 : mode === 'months' ? 12 : 144
  const unit = mode === 'days' ? 'месяц' : mode === 'months' ? 'год' : 'период'
  const canPrev = mode === 'days' ? first > minDay : mode === 'months' ? year > minYear : rangeStart > minYear
  const canNext =
    mode === 'days'
      ? makeDay(year, month + 1, 1) <= maxDay
      : mode === 'months'
        ? year < maxYear
        : rangeStart + 11 < maxYear

  useLayoutEffect(() => {
    const dialog = ref.current!
    function place() {
      if (matchMedia('(max-width: 520px)').matches) {
        dialog.style.removeProperty('left')
        dialog.style.removeProperty('top')
        return
      }
      const rect = (anchor.closest('.dateNav') || anchor).getBoundingClientRect()
      const w = dialog.offsetWidth,
        h = dialog.offsetHeight
      const x = Math.max(10, Math.min(rect.left, innerWidth - w - 10))
      const below = rect.bottom + 8
      const y =
        below + h <= innerHeight - 10
          ? below
          : rect.top - h - 8 >= 10
            ? rect.top - h - 8
            : innerHeight - h - 10
      dialog.style.left = x + 'px'
      dialog.style.top = Math.max(10, y) + 'px'
    }
    dialog.showModal()
    place()
    window.addEventListener('resize', place)
    const observer = new ResizeObserver(place)
    observer.observe(dialog)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      dialog.close()
      if (anchor.isConnected) anchor.focus({ preventScroll: true })
    }
  }, [anchor])
  useLayoutEffect(() => {
    if (!focusGrid.current) return
    ref.current?.querySelector<HTMLButtonElement>('.calGrid [tabindex="0"]')?.focus({ preventScroll: true })
    focusGrid.current = false
  }, [cursor, mode])

  function go(next: string, view: Mode = mode) {
    if (clamp(next) === cursor && mode === view) return
    focusGrid.current = true
    setCursor(clamp(next))
    setMode(view)
  }
  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    const columns = mode === 'days' ? 7 : 3
    const offsets: Record<string, number> = {
      ArrowUp: -columns,
      ArrowDown: columns,
      ArrowLeft: -1,
      ArrowRight: 1,
    }
    if (e.key in offsets) {
      const delta = offsets[e.key]
      go(mode === 'days' ? shiftDay(cursor, delta) : moveMonth(cursor, delta * (mode === 'years' ? 12 : 1)))
    } else if (e.key === 'Home' || e.key === 'End') {
      if (mode !== 'days') return
      go(shiftDay(cursor, (e.key === 'Home' ? 0 : 6) - mondayIndex(cursor)))
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      go(moveMonth(cursor, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey && mode === 'days' ? 12 : step)))
    } else return
    e.preventDefault()
  }
  return (
    <dialog
      className="calendar"
      ref={ref}
      aria-label="Выбрать дату"
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        finish()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
          finish()
      }}
    >
      <div className="calHead">
        <button
          className="calTitle"
          type="button"
          aria-live="polite"
          onClick={() => go(cursor, mode === 'days' ? 'months' : mode === 'months' ? 'years' : 'days')}
        >
          {title}
          <Icon name="ChevronDown" size={16} />
        </button>
        <button
          type="button"
          className="calArrow"
          aria-label={'Предыдущий ' + unit}
          disabled={!canPrev}
          onClick={() => setCursor(moveMonth(cursor, -step))}
        >
          <Icon name="ChevronLeft" size={18} />
        </button>
        <button
          type="button"
          className="calArrow"
          aria-label={'Следующий ' + unit}
          disabled={!canNext}
          onClick={() => setCursor(moveMonth(cursor, step))}
        >
          <Icon name="ChevronRight" size={18} />
        </button>
      </div>
      {mode === 'days' && (
        <div className="calWeek" aria-hidden="true">
          {weekdays.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      )}
      <div
        className={'calGrid ' + (mode === 'days' ? 'calDays' : 'calPeriod')}
        role="group"
        aria-label={title}
        onKeyDown={navigate}
      >
        {mode === 'days'
          ? Array.from({ length: 42 }, (_, i) => {
              const day = shiftDay(gridStart, i)
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  tabIndex={day === cursor ? 0 : -1}
                  disabled={day < minDay || day > maxDay}
                  aria-label={label.format(new Date(day))}
                  aria-pressed={day === value}
                  aria-current={day === today ? 'date' : undefined}
                  className={day.slice(0, 7) === first.slice(0, 7) ? '' : 'calOutside'}
                  onClick={() => finish(day)}
                >
                  {Number(day.slice(8))}
                </button>
              )
            })
          : months.map((text, i) => {
              const byYear = mode === 'years'
              const y = byYear ? rangeStart + i : year
              const chosen = byYear
                ? value.startsWith(String(y))
                : value.startsWith(makeDay(y, i, 1).slice(0, 7))
              return (
                <button
                  type="button"
                  key={i}
                  disabled={y > maxYear}
                  tabIndex={(byYear ? y === year : i === month) ? 0 : -1}
                  aria-pressed={chosen}
                  onClick={() =>
                    go(moveMonth(cursor, byYear ? (y - year) * 12 : i - month), byYear ? 'months' : 'days')
                  }
                >
                  {byYear ? y : text}
                </button>
              )
            })}
      </div>
      <div className="calFoot">
        <button type="button" onClick={() => finish(today)}>
          <Icon name="CalendarDays" size={17} />
          Сегодня
        </button>
        <button type="button" onClick={() => finish()}>
          Закрыть
        </button>
      </div>
    </dialog>
  )
}

export function DateButton({
  value,
  onSelect,
  children,
  today = localDay(),
}: {
  value: string
  onSelect: (day: string) => void
  children?: ReactNode
  today?: string
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [year, month, day] = value.split('-')
  return (
    <>
      <button
        className={children ? 'pickdate' : 'calField'}
        type="button"
        data-action={children ? 'date' : 'form-date'}
        aria-label={children ? 'Выбрать дату' : 'Дата, ' + label.format(new Date(value))}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
      >
        {children || (
          <time dateTime={value}>
            <span>{day}</span>.<span>{month}</span>.<span>{year}</span>
          </time>
        )}
        <Icon name={children ? 'ChevronDown' : 'Calendar'} size={children ? 15 : 18} />
      </button>
      {anchor &&
        createPortal(
          <Calendar
            anchor={anchor}
            value={value}
            today={today}
            finish={(day) => {
              setAnchor(null)
              if (day) onSelect(day)
            }}
          />,
          document.body,
        )}
    </>
  )
}

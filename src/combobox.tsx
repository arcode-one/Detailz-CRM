import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui'
import { cars, clock, minutes, states } from '../shared/model'

const times = Array.from({ length: 96 }, (_, i) => clock(i * 15))
const posts = ['Пост 1', 'Пост 2', 'Пост 3']
const timePattern = '([01][0-9]|2[0-3]):[0-5][0-9]'
export const validTime = new RegExp('^' + timePattern + '$')

function timeText(text: string) {
  const digits = text.replace(/[^0-9]/g, '').slice(0, 4)
  if (/^\d:\d{0,2}$/.test(text)) return '0' + text
  if (digits.length > 2) return digits.slice(0, 2) + ':' + digits.slice(2)
  return digits + (digits.length === 2 && text.endsWith(':') ? ':' : '')
}

type Props = {
  label: string
  items: readonly string[]
  value: string
  onChange: (value: string) => void
  filter?: 'bayFilter' | 'statusFilter'
  entry?: 'model' | 'start' | 'end'
}

function Combo({ label, items, value, onChange, filter, entry }: Props) {
  const listId = useId()
  const ref = useRef<HTMLButtonElement | HTMLInputElement | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const prefix = useRef({ key: '', at: 0 })
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [focused, setFocused] = useState(false)
  const time = entry === 'start' || entry === 'end'
  const options = query ? items.filter((s) => s.toLowerCase().includes(query.toLowerCase())) : items
  const visible = open && !!options.length
  const selected = options.indexOf(value)

  function show() {
    setQuery('')
    setActive(-1)
    setOpen(true)
  }
  function choose(text: string) {
    setOpen(false)
    ref.current?.focus({ preventScroll: true })
    if (text !== value) onChange(text)
  }
  function edit(text: string) {
    setActive(-1)
    if (time) {
      setOpen(false)
      onChange(timeText(text))
    } else {
      setQuery(text.trim())
      setOpen(true)
      onChange(text)
    }
  }

  useLayoutEffect(() => {
    if (!open) return
    const anchor = ref.current!
    function outside(e: Event) {
      const target = e.target as Node
      if (!anchor.contains(target) && !menu.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!visible) return
    const anchor = ref.current!,
      list = menu.current!
    const viewport = window.visualViewport
    const scrollParent = anchor.closest('.panelBody')
    function position() {
      const rect = anchor.getBoundingClientRect()
      const left = (viewport?.offsetLeft || 0) + 8,
        top = (viewport?.offsetTop || 0) + 8
      const right = left + (viewport?.width || innerWidth) - 16,
        bottom = top + (viewport?.height || innerHeight) - 16
      const bounds = scrollParent?.getBoundingClientRect()
      if (
        rect.bottom <= Math.max(top, bounds?.top ?? top) ||
        rect.top >= Math.min(bottom, bounds?.bottom ?? bottom)
      ) {
        setOpen(false)
        return
      }
      const width = Math.min(right - left, Math.max(rect.width, entry === 'model' ? 225 : filter ? 172 : 148))
      const x = filter === 'statusFilter' ? rect.right - width : rect.left
      list.style.width = width + 'px'
      list.style.left = Math.max(left, Math.min(x, right - width)) + 'px'
      const below = bottom - rect.bottom - 6,
        above = rect.top - top - 6
      const up = below < Math.min(286, list.scrollHeight + 2) && above > below
      list.style.maxHeight = Math.min(286, Math.max(0, up ? above : below)) + 'px'
      list.style.top = (up ? rect.top - 6 - list.offsetHeight : rect.bottom + 6) + 'px'
    }
    // Список над прокручиваемой формой и её границами, без перехвата фокуса.
    list.showPopover?.()
    position()
    const observer = new ResizeObserver(position)
    observer.observe(anchor)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      if ('hidePopover' in list && list.matches(':popover-open')) list.hidePopover()
    }
  }, [visible, entry, filter, options.length])

  useLayoutEffect(() => {
    const list = menu.current
    if (!visible || !list) return
    const index =
      active >= 0
        ? active
        : selected >= 0
          ? selected
          : time && validTime.test(value)
            ? Math.min(times.length - 1, Math.round(minutes(value) / 15))
            : -1
    const item = list.children[index] as HTMLElement | undefined
    if (!item) {
      list.scrollTop = 0
      return
    }
    if (active < 0) list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2
    else if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop - 4
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight + 4
  }, [visible, active, selected, time, value])

  function keyDown(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    const key = e.key
    if (key === 'Tab') {
      setOpen(false)
      return
    }
    if (key === 'Escape' && visible) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      return
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault()
      const dir = key === 'ArrowDown' ? 1 : -1
      const base = active >= 0 ? active : selected
      if (!visible) show()
      const count = visible ? options.length : items.length
      const start = visible ? base : items.indexOf(value)
      setActive(start < 0 ? (dir === 1 ? 0 : count - 1) : Math.max(0, Math.min(count - 1, start + dir)))
      return
    }
    if (visible && (key === 'Enter' || (!entry && key === ' '))) {
      e.preventDefault()
      if (active >= 0) choose(options[active])
      else setOpen(false)
      return
    }
    if (entry) return
    if (key === 'Home' || key === 'End') {
      e.preventDefault()
      if (!open) show()
      setActive(key === 'Home' ? 0 : items.length - 1)
    } else if (key.length === 1 && key !== ' ' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      const at = performance.now()
      const search = (at - prefix.current.at < 650 ? prefix.current.key : '') + key.toLowerCase()
      prefix.current = { key: search, at }
      const index = items.findIndex((v) => v.toLowerCase().startsWith(search))
      if (index !== -1) {
        if (!open) show()
        setActive(index)
      }
    }
  }

  const control = {
    role: 'combobox',
    'aria-label': label,
    'aria-controls': visible ? listId : undefined,
    'aria-expanded': visible,
    'aria-haspopup': 'listbox' as const,
    'aria-activedescendant': visible && active >= 0 ? listId + '-' + active : undefined,
    onKeyDown: keyDown,
  }
  const trigger = entry ? (
    <span className="fieldBox">
      <input
        {...control}
        ref={(el) => {
          ref.current = el
        }}
        name={entry}
        type="text"
        autoComplete="off"
        required
        value={value}
        aria-autocomplete={time ? 'none' : 'list'}
        inputMode={time ? 'numeric' : 'text'}
        pattern={time ? timePattern : undefined}
        placeholder={time ? 'ЧЧ:ММ' : 'Марка и модель'}
        maxLength={time ? 5 : 32}
        onChange={(e) => edit(e.target.value)}
        onFocus={(e) => {
          setFocused(true)
          if (time) e.target.select()
        }}
        onBlur={() => setFocused(false)}
        onClick={(e) => {
          if (time && !visible) e.currentTarget.select()
          if (visible) setOpen(false)
          else show()
        }}
        className={time && !focused && validTime.test(value) ? 'formattedTime' : undefined}
      />
      {time && !focused && validTime.test(value) && (
        <time dateTime={value} aria-hidden="true">
          <span>{value.slice(0, 2)}</span>:<span>{value.slice(3)}</span>
        </time>
      )}
      <Icon name={time ? 'Clock3' : 'ChevronDown'} size={18} />
    </span>
  ) : (
    <button
      {...control}
      type="button"
      ref={(el) => {
        ref.current = el
      }}
      id={filter}
      className={filter ? 'filter' : 'choice'}
      onClick={() => (visible ? setOpen(false) : show())}
    >
      {filter === 'bayFilter' && <Icon name="SlidersHorizontal" size={16} />}
      <span>{value}</span>
      <Icon name="ChevronDown" size={filter ? 15 : 18} />
    </button>
  )
  return (
    <>
      {trigger}
      {visible &&
        ref.current &&
        createPortal(
          <div
            ref={menu}
            className="choices"
            id={listId}
            role="listbox"
            aria-label={label}
            popover="manual"
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((text, i) => (
              <div
                key={text}
                id={listId + '-' + i}
                role="option"
                aria-selected={value === text}
                className={active === i ? 'highlighted' : undefined}
                onClick={(e) => {
                  e.stopPropagation()
                  choose(text)
                }}
              >
                <span>{text}</span>
                {value === text && <Icon name="Check" size={17} />}
              </div>
            ))}
          </div>,
          ref.current.closest('dialog') ?? document.body,
        )}
    </>
  )
}

type Numeric = { value: number; onChange: (value: number) => void }
export function Filters({ bay, status }: { bay: Numeric; status: Numeric }) {
  const bays = ['Все посты', ...posts],
    statuses = ['Все статусы', ...states]
  return (
    <>
      <Combo
        filter="bayFilter"
        label="Фильтр по посту"
        items={bays}
        value={bays[bay.value]}
        onChange={(s) => bay.onChange(bays.indexOf(s))}
      />
      <Combo
        filter="statusFilter"
        label="Фильтр по статусу"
        items={statuses}
        value={statuses[status.value + 1]}
        onChange={(s) => status.onChange(statuses.indexOf(s) - 1)}
      />
    </>
  )
}
export function Choice({
  name,
  label,
  items = posts,
  value,
  onChange,
}: Numeric & { name: string; label: string; items?: readonly string[] }) {
  const offset = name === 'bay' ? 1 : 0
  return (
    <label className="field">
      <span>{label}</span>
      <input type="hidden" name={name} value={value} />
      <span className="fieldBox">
        <Combo
          label={label}
          value={items[value - offset]}
          items={items}
          onChange={(text) => onChange(items.indexOf(text) + offset)}
        />
      </span>
    </label>
  )
}
export function ModelField({ initial = '' }: { initial?: string }) {
  const [model, setModel] = useState(initial)
  return <Combo label="Автомобиль" entry="model" items={cars} value={model} onChange={setModel} />
}
export function TimeField({
  name,
  value,
  onChange,
}: {
  name: 'start' | 'end'
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Combo
      label={name === 'start' ? 'Начало' : 'Окончание'}
      entry={name}
      items={times}
      value={value}
      onChange={onChange}
    />
  )
}

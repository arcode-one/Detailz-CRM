import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { ReactNode } from 'react'
import { Calendar } from './calendar'
import { BookingForm, type FormProps } from './booking-form'
import { Filters } from './combobox'
export { demoWindow } from '../shared/demo'
export { amount, cars, duration, masters, services, states } from '../shared/model'

function mount(container: HTMLElement, content: ReactNode) {
  const root = createRoot(container)
  flushSync(() => root.render(content))
  return () => root.unmount()
}

export function booking(container: HTMLElement, props: FormProps) {
  return mount(container, <BookingForm {...props} />)
}
export function filters(
  container: HTMLElement,
  bay: number,
  status: number,
  onChange: (bay: number, status: number) => void,
) {
  return mount(
    container,
    <Filters
      bay={{ value: bay, onChange: (value) => onChange(value, status) }}
      status={{ value: status, onChange: (value) => onChange(bay, value) }}
    />,
  )
}

// В file://-прототипе основная страница остаётся обычным HTML.
export function calendar(
  anchor: HTMLButtonElement,
  value: string,
  today: string,
  onSelect: (day: string) => void,
) {
  const mount = document.createElement('div')
  document.body.append(mount)
  const root = createRoot(mount)
  anchor.setAttribute('aria-expanded', 'true')
  function finish(day?: string) {
    root.unmount()
    mount.remove()
    anchor.setAttribute('aria-expanded', 'false')
    if (day) onSelect(day)
  }
  root.render(<Calendar anchor={anchor} value={value} today={today} finish={finish} />)
}

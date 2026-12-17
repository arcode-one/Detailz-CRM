import { useState, type FormEvent, type ReactNode } from 'react'
import { clock, masters, minutes, services, suggested, type Draft, type Visit } from '../shared/model'
import type { Panel } from './ui'
import { Feedback } from './sheet'
import { Choice, ModelField, TimeField, validTime } from './combobox'
import { DateButton } from './calendar'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
function DateField({ day, today }: { day: string; today?: string }) {
  const [date, setDate] = useState(day)
  return (
    <Field label="Дата">
      <input type="hidden" name="date" value={date} />
      <span className="fieldBox">
        <DateButton value={date} onSelect={setDate} today={today} />
      </span>
    </Field>
  )
}

export interface FormProps {
  panel: Extract<Panel, { kind: 'form' }>
  rows: Visit[]
  day: string
  today?: string
  error?: string
  busy?: boolean
  onSave: (values: Draft) => string | void
}
export function BookingForm({ panel, rows, day, today, error: remoteError, busy, onSave }: FormProps) {
  const { visit: v, from } = panel
  const contact = v || from
  const [bay, setBay] = useState(v?.bay ?? panel.bay ?? 1)
  const [service, setService] = useState(v?.service ?? panel.service ?? 2)
  const [master, setMaster] = useState(v?.master ?? bay - 1)
  const [price, setPrice] = useState(String(v?.price ?? services[service].price))
  const [start, setStart] = useState(
    () => v?.start ?? clock(suggested(rows, day, bay, master, services[service].duration, today)),
  )
  const [end, setEnd] = useState(() => v?.end ?? clock(minutes(start) + services[service].duration))
  const [error, setError] = useState('')
  function updateEnd(time: string, index: number) {
    if (!validTime.test(time)) return
    const n = minutes(time) + services[index].duration
    setEnd(n >= 1440 ? '' : clock(n))
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const read = (key: string) => String(data.get(key) ?? '').trim()
    const values: Draft = {
      client: read('client'),
      model: read('model'),
      plate: read('plate').toUpperCase(),
      phone: read('phone'),
      date: read('date'),
      bay: Number(read('bay')),
      service,
      master,
      start,
      end,
      price: Number(price),
      note: read('note'),
    }
    if (!values.client || !values.model || !values.plate || values.phone.replace(/\D/g, '').length < 6) {
      setError('Проверь имя, телефон, автомобиль и госномер.')
      return
    }
    if (!validTime.test(start) || !validTime.test(end)) {
      setError('Введи время в формате ЧЧ:ММ.')
      return
    }
    if (start >= end) {
      setError('Укажи окончание позже начала в пределах дня.')
      return
    }
    setError(onSave(values) || '')
  }
  return (
    <form id="bookingForm" autoComplete="off" onSubmit={submit}>
      <div className="pair">
        <Field label="Клиент">
          <input
            name="client"
            defaultValue={contact?.client}
            maxLength={48}
            required
            placeholder="Имя и фамилия"
          />
        </Field>
        <Field label="Телефон">
          <input
            name="phone"
            type="tel"
            defaultValue={contact?.phone}
            maxLength={22}
            minLength={6}
            required
            placeholder="+7 (___) ___-__-__"
          />
        </Field>
      </div>
      <div className="pair">
        <Field label="Автомобиль">
          <ModelField initial={contact?.model} />
        </Field>
        <Field label="Госномер">
          <input
            name="plate"
            defaultValue={contact?.plate}
            maxLength={14}
            placeholder="А 123 ВС 196"
            required
          />
        </Field>
      </div>

      <div className="rule" />
      <div className="serviceField">
        <Choice
          label="Услуга"
          name="service"
          value={service}
          items={services.map((s) => s.name)}
          onChange={(index) => {
            setService(index)
            setPrice(String(services[index].price))
            updateEnd(start, index)
          }}
        />
        <p id="serviceDesc">{services[service].description}</p>
      </div>
      <div className="pair">
        <DateField day={v?.date || day} today={today} />
        <Choice
          label="Пост"
          name="bay"
          value={bay}
          onChange={(n) => {
            setBay(n)
            setMaster(n - 1)
          }}
        />
      </div>
      <div className="pair">
        <Field label="Начало">
          <TimeField
            name="start"
            value={start}
            onChange={(time) => {
              setStart(time)
              updateEnd(time, service)
            }}
          />
        </Field>
        <Field label="Окончание">
          <TimeField name="end" value={end} onChange={setEnd} />
        </Field>
      </div>
      <div className="pair">
        <Choice label="Мастер" name="master" value={master} items={masters} onChange={setMaster} />
        <Field label="Сумма, руб.">
          <input
            type="number"
            required
            name="price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            min="0"
            max="9999999"
          />
        </Field>
      </div>
      <Field label="Комментарий">
        <textarea
          rows={2}
          name="note"
          defaultValue={v?.note}
          placeholder="Пожелания клиента"
          maxLength={300}
        />
      </Field>
      <Feedback message={error || remoteError} />
    </form>
  )
}

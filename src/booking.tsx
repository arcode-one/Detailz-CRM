import type { Open, Panel } from './ui'
import type { Visit, Draft } from '../shared/model'
import { BookingForm } from './booking-form'
import { Sheet } from './sheet'
import { useChange } from './api'

interface Props {
  panel: Extract<Panel, { kind: 'form' }>
  rows: Visit[]
  day: string
  open: Open
  saved: (date: string, message: string) => void
}
export function Booking({ panel, rows, day, open, saved }: Props) {
  const v = panel.visit
  const change = useChange()
  function save(values: Draft) {
    change.mutate(v ? { kind: 'edit', id: v.id, version: v.version, values } : { kind: 'create', values }, {
      onSuccess: () => saved(values.date, v ? 'Запись обновлена' : 'Запись создана'),
    })
  }
  return (
    <Sheet
      title={v ? 'Изменить запись' : 'Новая запись'}
      open={open}
      busy={change.isPending}
      footer={
        <>
          <button
            className="btn"
            type="button"
            disabled={change.isPending}
            onClick={() => open(v ? { kind: 'visit', id: v.id } : null)}
          >
            Отмена
          </button>
          <button className="btn primary" form="bookingForm" disabled={change.isPending}>
            {change.isPending ? 'Сохранение…' : v ? 'Сохранить' : 'Создать запись'}
          </button>
        </>
      }
    >
      <BookingForm
        panel={panel}
        rows={rows}
        day={day}
        onSave={save}
        error={change.error?.message}
        busy={change.isPending}
      />
    </Sheet>
  )
}

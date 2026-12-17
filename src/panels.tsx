import { useState, useRef } from 'react'
import { amount, dateLong, masters, services, byTime, localDay, phoneKey, type Visit } from '../shared/model'
import { Badge, Car, Icon, Plate, Stripes, type Open, type Panel } from './ui'
import { useChange } from './api'
import { Feedback, Sheet } from './sheet'
import { Booking } from './booking'

interface Props {
  panel: Panel
  rows: Visit[]
  day: string
  open: Open
  setDay: (day: string, home?: boolean) => void
  notify: (message: string) => void
}

function VisitPanel({ v, open, notify }: { v: Visit; open: Open; notify: Props['notify'] }) {
  const action = useChange()
  const { id, version, status } = v
  const busy = action.isPending
  const details = [
    ['Когда', dateLong(v.date) + ', ' + v.start + ' – ' + v.end],
    ['Услуга', services[v.service].name],
    ['Пост', 'Пост ' + v.bay],
    ['Мастер', masters[v.master]],
  ]
  function move() {
    action.mutate(
      { kind: 'advance', id, version },
      {
        onSuccess: () => {
          open(null)
          notify(['Машина в работе', 'Машина готова к выдаче', 'Машина выдана'][status])
        },
      },
    )
  }
  return (
    <Sheet
      title={'Запись № ' + String(id).padStart(3, '0')}
      open={open}
      busy={busy}
      footer={
        <>
          <button
            className="btn"
            disabled={busy}
            data-action={'edit:' + id}
            onClick={() => open({ kind: 'form', visit: v })}
          >
            <Icon name="Pencil" size={18} />
            Изменить
          </button>
          {status < 3 && (
            <button className="btn primary" disabled={busy} data-action={'move:' + id} onClick={move}>
              {['Начать работу', 'Завершить работу', 'Выдать машину'][status]}
              <Icon name="ArrowRight" size={18} />
            </button>
          )}
        </>
      }
    >
      <section className={'summary b' + v.bay}>
        <Stripes />
        <Badge status={status} />
        <h3>{v.model}</h3>
        <Plate value={v.plate} />
        <Car model={v.model} />
      </section>
      <section className="details">
        {details.map(([label, value]) => (
          <div className="detail" key={label}>
            <span>{label}</span>
            <b>{label === 'Мастер' ? <span className="master">{value}</span> : value}</b>
          </div>
        ))}
      </section>
      <section className="contact">
        <span className="info">
          <b>{v.client}</b>
          <span>{v.phone}</span>
        </span>
        <button
          className="square"
          aria-label="История клиента"
          data-action={'client:' + id}
          disabled={busy}
          onClick={() => open({ kind: 'client', id })}
        >
          <Icon name="ChevronRight" size={18} />
        </button>
      </section>
      {v.note && <p className="note tw:whitespace-pre-line">{v.note}</p>}
      <section className="payment">
        <span className="info">
          <span>Стоимость</span>
          <b>{amount(v.price)}</b>
        </span>
        {status === 3 ? (
          <span className="btn paid">
            <Icon name="CircleCheck" size={17} />
            Оплачено
          </span>
        ) : (
          <button
            className={'btn' + (v.paid ? ' paid' : '')}
            data-action={'pay:' + id}
            disabled={busy}
            title={v.paid ? 'Отменить отметку об оплате' : 'Отметить оплату'}
            onClick={() => action.mutate({ kind: 'payment', id, version, paid: !v.paid })}
          >
            <Icon name={v.paid ? 'CircleCheck' : 'Wallet'} size={17} />
            {v.paid ? 'Оплачено' : 'Принять оплату'}
          </button>
        )}
      </section>
      <Feedback message={action.error?.message} />
    </Sheet>
  )
}
function Mini({ v, open, history }: { v: Visit; open: Open; history?: boolean }) {
  return (
    <button className="mini" data-action={'view:' + v.id} onClick={() => open({ kind: 'visit', id: v.id })}>
      <Car model={v.model} />
      <span className="info">
        <b>{v.model}</b>
        <span>{history ? dateLong(v.date) + ', ' + v.start : v.client + ' · ' + v.plate}</span>
        {!history && <span>{dateLong(v.date) + ', ' + v.start}</span>}
      </span>
      <Icon name="ChevronRight" size={16} />
    </button>
  )
}
function Search({ rows, open }: Pick<Props, 'rows' | 'open'>) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s()+-]/g, '')
      .replace(/ё/g, 'е')
  const q = clean(query)
  const found = rows.filter((v) =>
    [v.client, v.model, v.plate, v.phone, phoneKey(v.phone)].some((s) => clean(s).includes(q)),
  )
  return (
    <Sheet title="Поиск" open={open}>
      <div className="searchBox">
        <input
          id="q"
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          type="search"
          aria-label="Поиск"
          placeholder="Имя, телефон, автомобиль или госномер"
        />
        <button
          className="square"
          type="button"
          aria-label="Очистить поиск"
          onClick={() => {
            setQuery('')
            input.current?.focus()
          }}
        >
          <Icon name="X" size={18} />
        </button>
      </div>
      <div id="results">
        {found.length ? (
          found.map((v) => <Mini key={v.id} v={v} open={open} />)
        ) : (
          <p className="empty">Ничего не найдено</p>
        )}
      </div>
    </Sheet>
  )
}
function Profile({ open, setDay, notify }: Pick<Props, 'open' | 'setDay' | 'notify'>) {
  const [confirm, setConfirm] = useState(false)
  const reset = useChange()
  const today = localDay()
  if (confirm)
    return (
      <Sheet
        title="Сбросить демо?"
        compact
        open={open}
        busy={reset.isPending}
        footer={
          <>
            <button className="btn" disabled={reset.isPending} onClick={() => setConfirm(false)}>
              Отмена
            </button>
            <button
              className="btn primary"
              data-action="confirm-reset"
              disabled={reset.isPending}
              onClick={() =>
                reset.mutate(
                  { kind: 'reset', date: today },
                  {
                    onSuccess: () => {
                      setDay(today, true)
                      notify('Демо восстановлено')
                    },
                  },
                )
              }
            >
              Сбросить
            </button>
          </>
        }
      >
        <p>Все твои изменения удалятся. Восстановится демо-расписание на сегодня и неделю в обе стороны.</p>
        <Feedback message={reset.error?.message} />
      </Sheet>
    )
  return (
    <Sheet
      title="Александр"
      compact
      open={open}
      footer={
        <button className="btn" data-action="reload" onClick={() => setConfirm(true)}>
          <Icon name="RotateCcw" size={17} />
          Сбросить демо
        </button>
      }
    >
      <p>Администратор студии «Detailz»</p>
      <p className="note">
        В расписании есть примеры за прошлую неделю и на семь дней вперёд. История хранится 30 дней с первого
        входа в этом браузере. Используй вымышленные данные. Оплата в демо только меняет статус.
      </p>
    </Sheet>
  )
}

export function Panels({ panel, rows, open, day, setDay, notify }: Props) {
  switch (panel.kind) {
    case 'search':
      return <Search rows={rows} open={open} />
    case 'account':
      return <Profile open={open} setDay={setDay} notify={notify} />
    case 'form':
      return (
        <Booking
          panel={panel}
          rows={rows}
          day={day}
          open={open}
          saved={(date, message) => {
            setDay(date, true)
            notify(message)
          }}
        />
      )
    default: {
      const v = rows.find((v) => v.id === panel.id)
      if (!v)
        return (
          <Sheet title="Запись недоступна" open={open} compact>
            Обнови расписание.
          </Sheet>
        )
      if (panel.kind === 'visit') return <VisitPanel open={open} v={v} notify={notify} />
      const history = rows.filter((r) => phoneKey(r.phone) === phoneKey(v.phone)).sort((a, b) => byTime(b, a))
      return (
        <Sheet
          title="Клиент"
          open={open}
          footer={
            <button
              className="btn primary"
              data-action={'repeat:' + v.id}
              onClick={() => open({ kind: 'form', from: v })}
            >
              <Icon name="Plus" />
              Новая запись
            </button>
          }
        >
          <div className="contact">
            <span className="info">
              <b>{v.client}</b>
              <span>{v.phone}</span>
            </span>
          </div>
          <h3>Записи клиента</h3>
          {history.map((r) => (
            <Mini key={r.id} v={r} open={open} history />
          ))}
        </Sheet>
      )
    }
  }
}

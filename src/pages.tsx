import { useState } from 'react'
import { Filters } from './combobox'
import { masters, services, amount, duration, phoneKey, type Visit } from '../shared/model'
import { Badge, Car, Plate, Stripes, Icon, NewButton, type Open } from './ui'

type Props = { rows: Visit[]; open: Open }
function Bay({ rows, open, bay }: Props & { bay: number }) {
  const v = rows.find((v) => v.bay === bay && (v.status === 1 || v.status === 2))
  if (!v) {
    const next = rows.find((v) => v.bay === bay && v.status === 0)
    const until = next ? ' до ' + next.start : ''
    return (
      <button
        data-action={'new:' + bay}
        className="bay free"
        onClick={() => open({ kind: 'form', bay })}
        aria-label={`Пост ${bay} свободен${until}. Добавить запись`}
      >
        <span className="bayHead">{'Пост ' + bay}</span>
        <b>{'Свободен' + until}</b>
        <span className="openPlus">
          <Icon name="Plus" />
        </span>
      </button>
    )
  }
  return (
    <button
      data-action={'view:' + v.id}
      className={'bay b' + bay}
      onClick={() => open({ kind: 'visit', id: v.id })}
    >
      <Stripes />
      <div className="bayHead">
        <span>{'Пост ' + bay}</span>
        <Badge status={v.status} />
      </div>
      <Car model={v.model} />
      <div className="bayInfo">
        <b>{v.model}</b>
        <Plate value={v.plate} />
      </div>
      <span className="bayTime">
        <Icon name={v.status === 2 ? 'CircleCheck' : 'Clock3'} size={16} />
        {v.status === 2 ? 'К выдаче' : 'До ' + v.end}
      </span>
    </button>
  )
}
function RecordRow({ v, open }: { v: Visit; open: Open }) {
  return (
    <button
      className="row booking"
      data-action={'view:' + v.id}
      onClick={() => open({ kind: 'visit', id: v.id })}
    >
      <span className="time">
        <b>{v.start}</b>
        <span>{v.end}</span>
      </span>
      <span className="vehicle">
        <Car model={v.model} />
        <span className="info">
          <b>{v.model}</b>
          <Plate value={v.plate} />
        </span>
      </span>
      <span className="service">{services[v.service].name}</span>
      <span className="post">{'Пост ' + v.bay}</span>
      <span className="master">{masters[v.master]}</span>
      <span className="cost">{amount(v.price)}</span>
      <Badge status={v.status} />
      <Icon name="ChevronRight" size={17} />
    </button>
  )
}
export function Schedule({ rows, open }: Props) {
  const [bay, setBay] = useState(0)
  const [status, setStatus] = useState(-1)
  const filtered = rows.filter((v) => (!bay || v.bay === bay) && (status === -1 || v.status === status))
  return (
    <>
      <section aria-label="Посты" className="bays">
        {[1, 2, 3].map((n) => (
          <Bay key={n} bay={n} open={open} rows={rows} />
        ))}
      </section>
      <section className="list">
        <div className="sectionHead">
          <h2>
            Записи на день <span className="count">{filtered.length}</span>
          </h2>
          <div className="filters">
            <Filters bay={{ value: bay, onChange: setBay }} status={{ value: status, onChange: setStatus }} />
          </div>
        </div>
        <div className="table">
          <div className="columns booking">
            {['Время', 'Автомобиль', 'Услуга', 'Пост', 'Мастер', 'Сумма', 'Статус'].map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
          {filtered.length ? (
            filtered.map((v) => <RecordRow v={v} open={open} key={v.id} />)
          ) : (
            <div className="empty">
              <Icon name="CalendarDays" size={28} />
              <b>{rows.length ? 'По этим фильтрам записей нет' : 'На этот день записей нет'}</b>
              {rows.length ? (
                <button
                  className="btn"
                  onClick={() => {
                    setBay(0)
                    setStatus(-1)
                  }}
                >
                  Сбросить фильтры
                </button>
              ) : (
                <NewButton open={open} />
              )}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
export function Clients({ rows, open }: Props) {
  const clients = [...new Map(rows.map((v) => [phoneKey(v.phone), v])).values()]
  return (
    <section className="table">
      <div className="sectionHead">
        <h2>
          Все клиенты <span className="count">{clients.length}</span>
        </h2>
        <button className="btn" data-action="search" onClick={() => open({ kind: 'search' })}>
          <Icon name="Search" size={17} />
          Поиск
        </button>
      </div>
      {clients.map((v) => (
        <button
          key={v.id}
          className="row customer"
          data-action={'client:' + v.id}
          onClick={() => open({ kind: 'client', id: v.id })}
        >
          <Car model={v.model} />
          <span className="info">
            <b>{v.client}</b>
            <span>{v.phone}</span>
          </span>
          <span className="info">
            <b>{v.model}</b>
            <Plate value={v.plate} />
          </span>
          <Icon name="ChevronRight" size={18} />
        </button>
      ))}
    </section>
  )
}
export function PriceList({ open }: { open: Open }) {
  return (
    <section className="table">
      {services.map((s, i) => (
        <button
          key={s.name}
          className="row srv"
          data-action={'service:' + i}
          aria-label={`Записать на услугу «${s.name}», ${duration(s.duration)}, ${amount(s.price)}`}
          onClick={() => open({ kind: 'form', service: i })}
        >
          <span className="serviceIcon">
            <Icon name={s.icon} size={22} />
          </span>
          <span className="info">
            <b>{s.name}</b>
            <span>{s.description}</span>
          </span>
          <span className="duration">{duration(s.duration)}</span>
          <b className="servicePrice">{amount(s.price)}</b>
          <span className="serviceAdd">
            <Icon name="Plus" size={18} />
          </span>
        </button>
      ))}
    </section>
  )
}
export function Finance({ rows, open }: Props) {
  const total = rows.reduce((s, v) => s + v.price, 0),
    paid = rows.reduce((s, v) => s + (v.paid ? v.price : 0), 0)
  const summary = { 'По записям': total, Оплачено: paid, 'К оплате': total - paid }
  return (
    <>
      <section className="numbers">
        {Object.entries(summary).map(([label, n]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{amount(n)}</b>
          </div>
        ))}
      </section>
      <section className="table">
        <div className="sectionHead">
          <h2>Оплата по записям</h2>
        </div>
        {rows.length ? (
          rows.map((v) => (
            <button
              key={v.id}
              data-action={'view:' + v.id}
              className="row money"
              onClick={() => open({ kind: 'visit', id: v.id })}
            >
              <Car model={v.model} />
              <span className="info">
                <b>{v.model}</b>
                <span>{services[v.service].name}</span>
              </span>
              <b>{amount(v.price)}</b>
              <span className={'badge ' + (v.paid ? 's2' : 's0')}>{v.paid ? 'Оплачено' : 'К оплате'}</span>
              <Icon name="ChevronRight" size={18} />
            </button>
          ))
        ) : (
          <div className="empty">На этот день записей нет</div>
        )}
      </section>
    </>
  )
}

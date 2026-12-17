import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, useLocation, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { byTime, dateLabel, localDay, maxDay, minDay, shiftDay } from '../shared/model'
import { useVisits } from './api'
import { Icon, ThemeToggle, NewButton, type Panel } from './ui'
import { Schedule, Clients, PriceList, Finance } from './pages'
import { Panels } from './panels'
import { DateButton } from './calendar'
import mark from '../assets/mark.svg'
import './style.css'

const tabs = [
  { path: '/', title: 'Расписание', icon: 'CalendarDays' },
  { path: '/clients', title: 'Клиенты', icon: 'UsersRound' },
  { path: '/services', title: 'Услуги', icon: 'Sparkles' },
  { path: '/finance', title: 'Финансы', icon: 'Wallet' },
] as const
const pages = import.meta.env.MODE === 'pages'
const Router = pages ? HashRouter : BrowserRouter
const cache = new QueryClient({
  defaultOptions: pages ? { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } } : {},
})
if (pages) {
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === 'detailz.demo.v1') void cache.invalidateQueries({ queryKey: ['visits'] })
  })
}
const atDay = (path: string, day: string) => (day === localDay() ? path : path + '?date=' + day)
function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const tab = Math.max(
    0,
    tabs.findIndex((t) => t.path === (location.pathname.replace(/\/$/, '') || '/')),
  )
  const query = useVisits()
  const today = query.data?.today ?? localDay()
  const param = new URLSearchParams(location.search).get('date')
  const day =
    param &&
    /^\d{4}-\d{2}-\d{2}$/.test(param) &&
    param >= minDay &&
    param <= maxDay &&
    Number.isFinite(Date.parse(param)) &&
    shiftDay(param, 0) === param
      ? param
      : today
  const [panel, open] = useState<Panel | null>(null)
  const [toast, setToast] = useState('')
  const timer = useRef<number>(0)
  function notify(message: string) {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2600)
  }
  function setDay(date: string, home = false) {
    open(null)
    navigate(atDay(home ? '/' : tabs[tab].path, date))
  }
  useEffect(() => {
    document.title = 'Detailz · ' + tabs[tab].title
    open(null)
    window.scrollTo(0, 0)
  }, [location.key, tab])
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
        e.preventDefault()
        if (!panel && query.data && !document.querySelector('.calendar[open]')) open({ kind: 'search' })
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [panel, query.data])
  const rows = query.data?.rows
  if (!rows)
    return (
      <main
        className="wrap tw:grid tw:min-h-dvh tw:place-content-center tw:justify-items-center tw:gap-5"
        aria-live="polite"
      >
        <span className="brand">
          <img src={mark} width={38} height={38} alt="" />
          <b>Detailz</b>
        </span>
        {query.isError ? (
          <>
            <p role="alert" className="tw:text-center">
              {query.error.message}
            </p>
            <button className="btn primary" onClick={() => query.refetch()}>
              Повторить
            </button>
          </>
        ) : (
          <p>Загружаем расписание…</p>
        )}
      </main>
    )
  const records = rows.filter((v) => v.date === day).sort(byTime)
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="home" aria-label="Detailz, расписание" onClick={() => setDay(today, true)}>
            <span className="brand">
              <img src={mark} width={38} height={38} alt="" />
              <b>Detailz</b>
            </span>
          </button>
          <nav aria-label="Разделы">
            {tabs.map((t, i) => (
              <button
                key={t.path}
                className={tab === i ? 'current' : ''}
                aria-current={tab === i ? 'page' : undefined}
                data-action={'tab:' + i}
                onClick={() => navigate(atDay(t.path, day))}
              >
                <Icon name={t.icon} size={19} />
                <span>{t.title}</span>
              </button>
            ))}
          </nav>
          <div className="account">
            <div className="tools">
              <button
                className="square"
                data-action="search"
                aria-label="Найти машину или клиента"
                onClick={() => open({ kind: 'search' })}
              >
                <Icon name="Search" size={21} />
              </button>
              <ThemeToggle />
            </div>
            <i className="divider" />
            <button
              className="profile"
              aria-label="Александр, профиль и настройки демо"
              data-action="account"
              onClick={() => open({ kind: 'account' })}
            >
              Александр
              <Icon name="ChevronDown" size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {query.isError && (
          <div
            className="note tw:mb-5 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-3"
            role="alert"
          >
            {pages ? query.error.message : 'Связь прервана. На экране последние загруженные данные.'}
            <button className="btn" onClick={() => query.refetch()}>
              Обновить
            </button>
          </div>
        )}
        <div className="heading">
          <h1>{tabs[tab].title}</h1>
          {(tab === 0 || tab === 3) && (
            <>
              <div className="dateNav">
                <button
                  className="square"
                  disabled={day === minDay}
                  aria-label="Предыдущий день"
                  data-action="prev"
                  onClick={() => setDay(shiftDay(day, -1))}
                >
                  <Icon name="ChevronLeft" size={18} />
                </button>
                <DateButton value={day} onSelect={setDay}>
                  <span>{dateLabel(day)}</span>
                </DateButton>
                <button
                  className="square"
                  disabled={day === maxDay}
                  aria-label="Следующий день"
                  data-action="next"
                  onClick={() => setDay(shiftDay(day, 1))}
                >
                  <Icon name="ChevronRight" size={18} />
                </button>
              </div>
              <button
                className={'today' + (day === today ? ' selected' : '')}
                data-action="today"
                onClick={() => setDay(today)}
              >
                Сегодня
              </button>
            </>
          )}
          <div className="end">
            <NewButton open={open} />
          </div>
        </div>
        {tab === 0 && <Schedule key={location.key + day} rows={records} open={open} />}
        {tab === 1 && <Clients rows={rows} open={open} />}
        {tab === 2 && <PriceList open={open} />}
        {tab === 3 && <Finance rows={records} open={open} />}
      </main>
      {panel && (
        <Panels
          key={panel.kind}
          panel={panel}
          open={open}
          day={day}
          rows={rows}
          setDay={setDay}
          notify={notify}
        />
      )}
      <div id="toast" role="status">
        {toast}
      </div>
    </>
  )
}
createRoot(document.getElementById('app')!).render(
  <QueryClientProvider client={cache}>
    <Router>
      <App />
    </Router>
  </QueryClientProvider>,
)

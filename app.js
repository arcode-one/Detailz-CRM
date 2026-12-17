const root = document.querySelector('#app'),
  panel = document.querySelector('#panel')
const text = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[c],
  )
const { amount, cars, duration, masters, services, states } = DetailzControls
const today = '2026-12-16'
const dateLong = (d) =>
  new Date(d + 'T12:00').toLocaleDateString(
    'ru-RU',
    d.slice(0, 4) === today.slice(0, 4) ? { day: 'numeric', month: 'long' } : undefined,
  )
const shortDay = (d) => new Date(d + 'T12:00').toLocaleDateString('ru-RU', { weekday: 'short' })
let bookings = DetailzControls.demoWindow(today, 'prototype').map((v, i) => ({ ...v, id: i + 1 }))
let day = today,
  tab = 0,
  bayFilter = 0,
  statusFilter = -1,
  nextId = bookings.length + 1,
  toastTimer
const tabs = ['Расписание', 'Клиенты', 'Услуги', 'Финансы'],
  symbols = ['CalendarDays', 'UsersRound', 'Sparkles', 'Wallet']
const action = (a, html, cl = '', label = '') =>
  `<button type="button" class="${cl}" data-action="${a}" ${label ? 'aria-label="' + text(label) + '"' : ''}>${html}</button>`
const nav = () =>
  `<nav aria-label="Разделы">${tabs.map((t, i) => action('tab:' + i, icon(symbols[i], 19) + `<span>${t}</span>`, tab === i ? 'current' : '')).join('')}</nav>`
const brand = `<span class="brand"><img src="assets/mark.svg" width="38" height="38" alt=""><b>Detailz</b></span>`
const header =
  () => `<header><div class="wrap top">${action('tab:0', brand, 'home', 'Detailz, расписание')}${nav()}
<div class="account"><div class="tools">${action('search', icon('Search', 21), 'square', 'Найти машину или клиента')}${themeButton()}</div><i class="divider"></i>
${action('account', 'Александр' + icon('ChevronDown', 16), 'profile', 'Александр, профиль и настройки демо')}</div></div></header>`
const badge = (s) =>
  `<span class="badge s${s}">${s === 3 ? icon('CheckCheck', 14) : icon('Circle', 8, true)}${states[s]}</span>`
const car = (model) => {
  const i = cars.indexOf(model)
  return i < 0
    ? `<span class="car unknown">${icon('CarFront', 60)}</span>`
    : `<span class="car car${i}" role="img" aria-label="${model}" style="background-position:${(i % 2) * 100}% ${Math.floor(i / 2) * 50}%"></span>`
}
const plate = (p) => {
  let m = p.match(/^(.+)\s(\d{2,3})$/)
  return `<span class="plate">${m ? text(m[1]) + `<small>${m[2]}</small>` : text(p || 'Без номера')}</span>`
}
const master = (m) => `<span class="master">${masters[m]}</span>`
const dayRecords = () => bookings.filter((b) => b.date === day).sort((a, b) => a.start.localeCompare(b.start))
const newBtn = () =>
  action('new', icon('Plus', 21) + '<span>Новая запись</span>', 'btn primary add', 'Новая запись')
function dateNav() {
  return `<div class="dateNav">
 ${action('prev', icon('ChevronLeft', 18), 'square', 'Предыдущий день')}
 <button class="pickdate" type="button" data-action="date" aria-label="Выбрать дату" aria-haspopup="dialog" aria-expanded="false"><span>${dateLong(day)}, ${shortDay(day)}</span>${icon('ChevronDown', 15)}</button>
 ${action('next', icon('ChevronRight', 18), 'square', 'Следующий день')}</div>`
}
function heading() {
  return `<div class="heading"><h1>${tabs[tab]}</h1>
 ${tab === 0 || tab === 3 ? dateNav() + action('today', 'Сегодня', 'today' + (day === today ? ' selected' : '')) : ''}
 <div class="end">${newBtn()}</div></div>`
}
const stripes = `<svg class="stripes" viewBox="0 0 300 200" fill="none" preserveAspectRatio="none" aria-hidden="true"><path d="M142 0h62L67 200H5z" fill="#ffffff" fill-opacity=".29"/><path d="M219 0h100L182 200H82z" fill="#ffffff" fill-opacity=".52"/></svg>`
function bays(records) {
  return `<section aria-label="Посты" class="bays">${[1, 2, 3]
    .map((n) => {
      const b = records.find((r) => r.bay === n && [1, 2].includes(r.status))
      const next = records.find((r) => r.bay === n && r.status === 0)
      if (!b) {
        const until = next ? ' до ' + next.start : ''
        return action(
          'new:' + n,
          `<span class="bayHead">Пост ${n}</span><b>Свободен${until}</b><span class="openPlus">${icon('Plus', 20)}</span>`,
          'bay free',
          `Пост ${n} свободен${until}. Добавить запись`,
        )
      }
      return action(
        'view:' + b.id,
        `${stripes}<div class="bayHead"><span>Пост ${n}</span>${badge(b.status)}</div>
 ${car(b.model)}<div class="bayInfo"><b>${text(b.model)}</b>${plate(b.plate)}</div>
 <span class="bayTime">${icon(b.status === 2 ? 'CircleCheck' : 'Clock3', 16)}${b.status === 2 ? 'К выдаче' : 'До ' + b.end}</span>`,
        'bay b' + n,
      )
    })
    .join('')}</section>`
}
function recordRow(b) {
  return action(
    'view:' + b.id,
    `<span class="time"><b>${b.start}</b><span>${b.end}</span></span>
 <span class="vehicle">${car(b.model)}<span class="info"><b>${text(b.model)}</b>${plate(b.plate)}</span></span>
 <span class="service">${text(services[b.service].name)}</span>
 <span class="post">Пост ${b.bay}</span>${master(b.master)}
 <span class="cost">${amount(b.price)}</span>${badge(b.status)}${icon('ChevronRight', 17)}`,
    'row booking',
  )
}
function schedule() {
  const records = dayRecords(),
    filtered = records.filter(
      (b) => (!bayFilter || b.bay === bayFilter) && (statusFilter === -1 || b.status === statusFilter),
    )
  return (
    bays(records) +
    `<section class="list">
 <div class="sectionHead"><h2>Записи на день <span class="count">${filtered.length}</span></h2><div class="filters"></div></div>
 <div class="table"><div class="columns booking"><span>Время</span><span>Автомобиль</span><span>Услуга</span><span>Пост</span><span>Мастер</span><span>Сумма</span><span>Статус</span></div>
 ${filtered.length ? filtered.map(recordRow).join('') : `<div class="empty">${icon('CalendarDays', 28)}<b>${records.length ? 'По этим фильтрам записей нет' : 'На этот день записей нет'}</b>${records.length ? action('reset', 'Сбросить фильтры', 'btn') : newBtn()}</div>`}</div></section>`
  )
}
let unmountFilters, unmountBooking
function render() {
  unmountFilters?.()
  unmountFilters = undefined
  document.title = 'Detailz · ' + tabs[tab]
  root.innerHTML =
    header() + `<main class="wrap">${heading()}${[schedule, clients, priceList, finance][tab]()}</main>`
  if (tab === 0) {
    unmountFilters = DetailzControls.filters(
      root.querySelector('.filters'),
      bayFilter,
      statusFilter,
      (bay, status) => {
        const trigger = document.activeElement.id
        bayFilter = bay
        statusFilter = status
        render()
        document.getElementById(trigger)?.focus({ preventScroll: true })
      },
    )
  }
}
function clients() {
  const list = [...new Map([...bookings].reverse().map((b) => [b.phone, b])).values()].reverse()
  return `<section class="table"><div class="sectionHead"><h2>Все клиенты <span class="count">${list.length}</span></h2>${action('search', icon('Search', 17) + 'Поиск', 'btn')}</div>${list.map((b) => action('client:' + b.id, `${car(b.model)}<span class="info"><b>${text(b.client)}</b><span>${text(b.phone)}</span></span><span class="info"><b>${text(b.model)}</b>${plate(b.plate)}</span>${icon('ChevronRight', 18)}`, 'row customer')).join('')}</section>`
}
function priceList() {
  return `<section class="table">${services
    .map(({ name, description: desc, price, duration: dur, icon: symbol }, i) =>
      action(
        'service:' + i,
        `
 <span class="serviceIcon">${icon(symbol, 22)}</span>
 <span class="info"><b>${name}</b><span>${desc}</span></span>
 <span class="duration">${duration(dur)}</span>
 <b class="servicePrice">${amount(price)}</b>
 <span class="serviceAdd">${icon('Plus', 18)}</span>`,
        'row srv',
        `Записать на услугу «${name}», ${duration(dur)}, ${amount(price)}`,
      ),
    )
    .join('')}</section>`
}

function finance() {
  let list = dayRecords(),
    all = list.reduce((s, b) => s + b.price, 0),
    paid = list.reduce((s, b) => s + (b.paid ? b.price : 0), 0)
  return `<section class="numbers">${[
    ['По записям', all],
    ['Оплачено', paid],
    ['К оплате', all - paid],
  ]
    .map(([l, v]) => `<div><span>${l}</span><b>${amount(v)}</b></div>`)
    .join(
      '',
    )}</section><section class="table"><div class="sectionHead"><h2>Оплата по записям</h2></div>${list.map((b) => action('view:' + b.id, `${car(b.model)}<span class="info"><b>${text(b.model)}</b><span>${services[b.service].name}</span></span><b>${amount(b.price)}</b><span class="badge ${b.paid ? 's2' : 's0'}">${b.paid ? 'Оплачено' : 'К оплате'}</span>${icon('ChevronRight', 18)}`, 'row money')).join('') || '<div class="empty">На этот день записей нет</div>'}</section>`
}

function clearBooking() {
  unmountBooking?.()
  unmountBooking = undefined
}
panel.addEventListener('close', () => {
  if (!panel.open) clearBooking()
})
function sheet(title, body, footer = '', narrow = false) {
  clearBooking()
  panel.innerHTML = `<div class="panelTop"><h2 id="panelTitle">${title}</h2>${action('close', icon('X', 22), 'square', 'Закрыть')}</div><div class="panelBody">${body}</div>${footer ? `<div class="panelBottom">${footer}</div>` : ''}`
  panel.className = narrow ? 'compact' : ''
  if (!panel.open) panel.showModal()
  panel.querySelector('.panelBody').scrollTop = 0
}
function notice(msg) {
  const el = document.querySelector('#toast')
  el.textContent = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.textContent = ''), 2600)
}
const find = (id) => bookings.find((b) => b.id === id)
const detail = (label, value) => `<div class="detail"><span>${label}</span><b>${value}</b></div>`
function view(b) {
  const hero = `<section class="summary b${b.bay}">${stripes}${badge(b.status)}<h3>${text(b.model)}</h3>${plate(b.plate)}${car(b.model)}</section>`
  const info = `<section class="details">${detail('Когда', dateLong(b.date) + ', ' + b.start + ' – ' + b.end)}
 ${detail('Услуга', services[b.service].name)}${detail('Пост', 'Пост ' + b.bay)}${detail('Мастер', master(b.master))}</section>
 <section class="contact"><span class="info"><b>${text(b.client)}</b><span>${text(b.phone)}</span></span>${action('client:' + b.id, icon('ChevronRight', 18), 'square', 'История клиента')}</section>
 ${b.note ? `<p class="note">${text(b.note)}</p>` : ''}
 <section class="payment"><span class="info"><span>Стоимость</span><b>${amount(b.price)}</b></span>
 ${action('pay:' + b.id, b.paid ? icon('CircleCheck', 17) + 'Оплачено' : icon('Wallet', 17) + 'Принять оплату', 'btn ' + (b.paid ? 'paid' : ''))}</section><p role="alert" id="err"></p>`
  const buttons =
    action('edit:' + b.id, icon('Pencil', 18) + 'Изменить', 'btn') +
    (b.status < 3
      ? action(
          'move:' + b.id,
          ['Начать работу', 'Завершить работу', 'Выдать машину'][b.status] + icon('ArrowRight', 18),
          'btn primary',
        )
      : '')
  sheet('Запись № ' + String(b.id).padStart(3, '0'), hero + info, buttons)
}
function bookingForm({ bay = 1, b, service = 2, from } = {}) {
  sheet(
    b ? 'Изменить запись' : 'Новая запись',
    '',
    action(b ? 'view:' + b.id : 'close', 'Отмена', 'btn') +
      `<button class="btn primary" form="bookingForm">${b ? 'Сохранить' : 'Создать запись'}</button>`,
  )
  unmountBooking = DetailzControls.booking(panel.querySelector('.panelBody'), {
    panel: { kind: 'form', bay, visit: b, service, from },
    rows: bookings,
    day,
    today,
    onSave(values) {
      const busy = bookings.find(
        (r) =>
          r.id !== b?.id &&
          r.date === values.date &&
          (r.bay === values.bay || r.master === values.master) &&
          r.start < values.end &&
          r.end > values.start,
      )
      if (busy)
        return (
          (busy.bay === values.bay ? 'Пост ' + busy.bay : 'Мастер ' + masters[busy.master]) +
          ' занят с ' +
          busy.start +
          ' до ' +
          busy.end +
          '. Выбери другое время.'
        )
      if (b && b.status > 0 && b.status < 3 && occupied({ ...b, ...values }))
        return 'Сначала освободи выбранный пост или мастера.'
      if (b) Object.assign(b, values)
      else bookings.push({ ...values, id: nextId++, status: 0, paid: false })
      day = values.date
      tab = 0
      resetFilters()
      panel.close()
      render()
      notice(b ? 'Запись обновлена' : 'Запись создана')
    },
  })
}
function errorMsg(msg) {
  const p = panel.querySelector('#err')
  p.textContent = msg
  p.scrollIntoView({ block: 'nearest' })
}
function occupied(b) {
  return bookings.find(
    (r) =>
      r.id !== b.id &&
      r.date === b.date &&
      ((r.bay === b.bay && (r.status === 1 || r.status === 2)) || (r.master === b.master && r.status === 1)),
  )
}
function mini(b, byClient = false) {
  return action(
    'view:' + b.id,
    `${car(b.model)}<span class="info"><b>${text(b.model)}</b><span>${byClient ? dateLong(b.date) + ', ' + b.start : text(b.client) + ' · ' + text(b.plate)}</span>${byClient ? '' : '<span>' + dateLong(b.date) + ', ' + b.start + '</span>'}</span>${icon('ChevronRight', 16)}`,
    'mini',
  )
}
function client(b) {
  const history = bookings
    .filter((r) => r.phone === b.phone)
    .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))
  sheet(
    'Клиент',
    `<div class="contact"><span class="info"><b>${text(b.client)}</b><span>${text(b.phone)}</span></span></div><h3>Записи клиента</h3>${history.map((r) => mini(r, true)).join('')}`,
    action('repeat:' + b.id, icon('Plus') + 'Новая запись', 'btn primary'),
  )
}
function search() {
  sheet(
    'Поиск',
    `<div class="searchBox"><input id="q" type="search" aria-label="Поиск" placeholder="Имя, телефон, автомобиль или госномер"><button class="square" type="button" aria-label="Очистить поиск">${icon('X', 18)}</button></div><div id="results"></div>`,
  )
  const q = panel.querySelector('#q')
  const update = () => {
    const normal = (t) => t.toLowerCase().replace(/[\s()+-]/g, '')
    const list = bookings.filter((r) =>
      normal([r.client, r.model, r.plate, r.phone].join('/')).includes(normal(q.value)),
    )
    panel.querySelector('#results').innerHTML =
      list.map((b) => mini(b)).join('') || '<p class="empty">Ничего не найдено</p>'
  }
  q.nextElementSibling.addEventListener('click', () => {
    q.value = ''
    update()
    q.focus()
  })
  q.addEventListener('input', update)
  update()
  q.focus()
}
function resetFilters() {
  bayFilter = 0
  statusFilter = -1
}
function setDay(value) {
  day = value
  resetFilters()
  panel.close()
  render()
}
document.addEventListener('click', (ev) => {
  if (ev.target === panel && ev.clientX < panel.getBoundingClientRect().left) {
    panel.close()
    return
  }
  const el = ev.target.closest('[data-action]')
  if (!el) return
  const [name, arg] = el.dataset.action.split(':'),
    id = Number(arg),
    b = find(id)
  switch (name) {
    case 'close':
      panel.close()
      break
    case 'tab':
      tab = id
      resetFilters()
      render()
      window.scrollTo(0, 0)
      break
    case 'today':
      setDay(today)
      break
    case 'prev':
    case 'next': {
      const next = new Date(Date.parse(day) + (name === 'prev' ? -1 : 1) * 86400000)
        .toISOString()
        .slice(0, 10)
      if (next >= '1900-01-01' && next <= '2100-12-31') setDay(next)
      break
    }
    case 'date':
      DetailzControls.calendar(el, day, today, setDay)
      break
    case 'view':
      view(b)
      break
    case 'reset':
      resetFilters()
      render()
      break
    case 'new':
      bookingForm({ bay: id || 1 })
      break
    case 'service':
      bookingForm({ service: id })
      break
    case 'repeat':
      bookingForm({ from: b })
      break
    case 'client':
      client(b)
      break
    case 'edit':
      bookingForm({ b })
      break
    case 'pay':
      b.paid = !b.paid
      render()
      view(b)
      break
    case 'move': {
      const busy = occupied(b)
      if (b.status === 0 && busy)
        return errorMsg('Сначала освободи пост или мастера. Сейчас там ' + busy.model + '.')
      if (b.status === 2 && !b.paid) return errorMsg('Сначала отметь оплату в карточке.')
      b.status++
      render()
      panel.close()
      notice(['', 'Машина в работе', 'Машина готова к выдаче', 'Машина выдана'][b.status])
      break
    }
    case 'search':
      search()
      break
    case 'account':
      sheet(
        'Александр',
        `<p>Администратор студии «Detailz»</p><p class="note">Демо на 16 декабря 2026 года. Записи и оплаты сбрасываются при перезагрузке. Выбранная тема сохраняется в браузере.</p>`,
        action('reload', icon('RotateCcw', 17) + 'Сбросить демо', 'btn'),
        true,
      )
      break
    case 'reload':
      location.reload()
  }
})
document.addEventListener('keydown', (ev) => {
  if ((ev.metaKey || ev.ctrlKey) && ev.code === 'KeyK') {
    ev.preventDefault()
    if (!panel.open && !document.querySelector('.calendar[open]')) search()
  }
})
render()

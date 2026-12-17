// Подставляем тему до загрузки стилей, чтобы фон не мигал при открытии.
const themeKey = 'detailz.theme'
const systemTheme = matchMedia('(prefers-color-scheme: dark)')
const localFile = location.protocol === 'file:'
let preference
try {
  preference = localStorage.getItem(themeKey)
} catch {}
if (!['light', 'dark'].includes(preference)) preference = null

function applyTheme(theme) {
  const dark = theme === 'dark'
  document.documentElement.dataset.theme = theme
  const button = document.querySelector('.themeToggle')
  if (button && !button.hasAttribute('data-react')) {
    button.setAttribute('aria-pressed', String(dark))
    button.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему'
    button.innerHTML = themeIcon(dark)
  }
  document.dispatchEvent(new Event('themechange'))
}

function chooseTheme(theme) {
  preference = theme
  try {
    localStorage.setItem(themeKey, theme)
  } catch {}
  applyTheme(theme)
}

function themeIcon(dark) {
  return icon(dark ? 'Sun' : 'Moon', 21)
}

function themeButton() {
  const dark = document.documentElement.dataset.theme === 'dark'
  return `<button type="button" class="square themeToggle" aria-label="Тёмная тема" aria-pressed="${dark}" title="${dark ? 'Включить светлую тему' : 'Включить тёмную тему'}">${themeIcon(dark)}</button>`
}

// У локальных HTML-файлов могут быть отдельные хранилища.
if (localFile && ['#dark', '#light'].includes(location.hash)) {
  chooseTheme(location.hash.slice(1))
  history.replaceState(null, '', location.href.split('#')[0])
} else {
  applyTheme(preference || (systemTheme.matches ? 'dark' : 'light'))
}

document.addEventListener('click', (event) => {
  if (event.target.closest('.themeToggle')) {
    chooseTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
  }
  const link = event.target.closest('a[data-theme-link]')
  if (localFile && link && preference) link.hash = preference
})
systemTheme.addEventListener('change', (event) => {
  if (!preference) applyTheme(event.matches ? 'dark' : 'light')
})
window.addEventListener('storage', (event) => {
  if (event.key !== themeKey && event.key !== null) return
  preference = ['light', 'dark'].includes(event.newValue) ? event.newValue : null
  applyTheme(preference || (systemTheme.matches ? 'dark' : 'light'))
})

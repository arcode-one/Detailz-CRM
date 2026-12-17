import { cpSync } from 'node:fs'
for (const file of [
  'app.css',
  'theme.js',
  'design/index.html',
  'design/library.css',
  'design/tokens.css',
  'screens',
  'assets',
]) {
  cpSync(file, 'dist/' + file, { recursive: true })
}

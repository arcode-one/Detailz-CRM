import { cpSync } from 'node:fs'
const output = process.argv[2] === 'dist-pages' ? 'dist-pages' : 'dist'
for (const file of [
  'app.css',
  'theme.js',
  'design/index.html',
  'design/library.css',
  'design/tokens.css',
  'screens',
  'assets',
]) {
  cpSync(file, output + '/' + file, { recursive: true })
}

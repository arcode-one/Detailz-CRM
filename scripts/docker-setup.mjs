import { existsSync, readFileSync, appendFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
if (
  !process.env.POSTGRES_PASSWORD &&
  !(existsSync('.env') && /^POSTGRES_PASSWORD=./m.test(readFileSync('.env', 'utf8')))
) {
  appendFileSync('.env', '\nPOSTGRES_PASSWORD=' + randomBytes(32).toString('hex') + '\n', { mode: 0o600 })
}
console.log('Готово. Для запуска используй docker compose up -d --build')

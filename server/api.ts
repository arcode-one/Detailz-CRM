import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { randomBytes, createHash } from 'node:crypto'
import { lt, sql } from 'drizzle-orm'
import type { Database } from './database.js'
import { commandSchema, daySchema, Problem } from '../shared/rules.js'
import { run, fillSchedule, loadDay } from './commands.js'
import { guests } from './schema.js'

const lifetime = 30 * 24 * 3600
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const cookieName = 'detailz_guest'
export async function api(db: Database) {
  const app = Fastify({ bodyLimit: 8192 })
  await app.register(cookie)
  app.setErrorHandler((err, request, reply) => {
    if (err instanceof Problem) return reply.code(err.status).send({ message: err.message })
    if (
      err instanceof Error &&
      'statusCode' in err &&
      typeof err.statusCode === 'number' &&
      err.statusCode < 500
    )
      return reply.code(err.statusCode).send({ message: 'Проверь формат запроса.' })
    console.error(
      'Ошибка обработки',
      request.routeOptions.url,
      err instanceof Error ? err.name : '',
      err instanceof Error && 'code' in err ? err.code : '',
    )
    return reply.code(500).send({ message: 'Сервер не смог обработать запрос. Попробуй ещё раз.' })
  })
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return
    reply.header('Cache-Control', 'no-store')
    if (
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json'))
    ) {
      throw new Problem('Недопустимый запрос.', 403)
    }
  })
  app.get('/api/health', async () => {
    await db.execute(sql`select 1`)
    return { ok: true }
  })
  app.get<{ Querystring: { today?: string } }>('/api/visits', async (req, reply) => {
    const today = daySchema.safeParse(req.query.today)
    if (!today.success) throw new Problem('Неверная дата.', 400)
    const token = req.cookies[cookieName]
    if (token) {
      const rows = await loadDay(db, hash(token), today.data)
      if (rows) return rows
    }
    const key = randomBytes(32).toString('hex')
    const id = hash(key)
    const records = await db.transaction(async (tx) => {
      await tx.insert(guests).values({ id, expiresAt: new Date(Date.now() + lifetime * 1000) })
      return fillSchedule(tx, id, today.data)
    })
    reply.setCookie(cookieName, key, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === 'true' || req.protocol === 'https',
      maxAge: lifetime,
    })
    return records
  })
  app.post('/api/commands', async (req) => {
    const token = req.cookies[cookieName]
    if (!token) throw new Problem('Разреши cookies и обнови страницу для работы в демо.', 401)
    const parsed = commandSchema.safeParse(req.body)
    if (!parsed.success) throw new Problem('Проверь данные записи, номер телефона и время.', 400)
    return run(db, hash(token), parsed.data)
  })
  const purge = async () => {
    try {
      await db.delete(guests).where(lt(guests.expiresAt, new Date()))
    } catch {
      console.error('Не удалось очистить истёкшие сессии')
    }
  }
  await purge()
  const timer = setInterval(purge, 3600000)
  timer.unref()
  app.addHook('onClose', async () => {
    clearInterval(timer)
  })
  return app
}

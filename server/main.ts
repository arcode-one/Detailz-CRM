import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { connect } from './database.js'
import { api } from './api.js'

const dev = process.argv.includes('--dev')
const connection = await connect()
const app = await api(connection.db)
app.addHook('onClose', () => connection.close())
try {
  if (!dev) {
    await app.register(fastifyStatic, { root: resolve('dist') })
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && /^\/(clients|services|finance)\/?$/.test(req.url.split('?')[0]))
        return reply.sendFile('index.html')
      return reply.code(404).send({ message: 'Страница не найдена.' })
    })
  }
  const vite = dev ? await (await import('vite')).createServer() : null
  if (vite) app.addHook('onClose', () => vite.close())
  const url = await app.listen({
    host: dev ? '127.0.0.1' : process.env.HOST || '127.0.0.1',
    port: dev ? 5138 : Number(process.env.PORT || 4173),
  })
  if (vite) {
    await vite.listen()
    vite.printUrls()
  } else console.log('Detailz ' + url)
  process.once('SIGINT', () => void app.close())
  process.once('SIGTERM', () => void app.close())
} catch (error) {
  await app.close()
  throw error
}

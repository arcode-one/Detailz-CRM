import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'

async function localCluster(test: boolean) {
  const id = createHash('sha256').update(process.cwd()).digest('hex').slice(0, 12)
  const root = join(homedir(), '.detailz', id, test ? 'tests' : 'dev')
  const port = test ? 55536 : 55535
  const config = join(root, 'local.key')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  if (!existsSync(config)) writeFileSync(config, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  const password = readFileSync(config, 'utf8').trim()
  const databaseDir = join(root, 'data')
  const connectionString = `postgres://detailz:${password}@127.0.0.1:${port}/postgres`
  if (existsSync(join(databaseDir, 'postmaster.pid'))) {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 1500 })
    try {
      await client.connect()
      return { connectionString, stop: async () => {} }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED') throw error
    } finally {
      await client.end()
    }
  }
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user: 'detailz',
    password,
    persistent: true,
    authMethod: 'scram-sha-256',
    initdbFlags: ['--locale=C', '--encoding=UTF8'],
    postgresFlags: ['-h', '127.0.0.1'],
    onLog: () => {},
  })
  if (!existsSync(join(databaseDir, 'PG_VERSION'))) await server.initialise()
  await server.start()
  return { connectionString, stop: () => server.stop() }
}

export async function connect(test = false) {
  const url = test ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL
  const cluster = url || (!test && process.env.PGHOST) ? null : await localCluster(test)
  const pool = new pg.Pool({
    connectionString: url || cluster?.connectionString,
    max: 8,
    connectionTimeoutMillis: 5000,
  })
  pool.on('error', (err) => console.error('PostgreSQL:', err.message))
  const close = async () => {
    await pool.end()
    await cluster?.stop()
  }
  try {
    await pool.query(readFileSync('server/schema.sql', 'utf8'))
    return { db: drizzle(pool), close }
  } catch (error) {
    await close()
    throw error
  }
}
export type Database = Awaited<ReturnType<typeof connect>>['db']

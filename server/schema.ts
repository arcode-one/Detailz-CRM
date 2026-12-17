import { pgTable, text, date, uuid, integer, boolean, timestamp, primaryKey } from 'drizzle-orm/pg-core'
export const guests = pgTable('detailz_guests', {
  id: text().primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  nextId: integer('next_id').notNull().default(7),
  lastDemoDay: date('last_demo_day'),
  demoThrough: date('demo_through'),
})
export const visits = pgTable(
  'detailz_visits',
  {
    guestId: text('guest_id')
      .notNull()
      .references(() => guests.id, { onDelete: 'cascade' }),
    id: integer().notNull(),
    version: uuid().defaultRandom().notNull(),
    autoDemo: boolean('auto_demo').notNull().default(false),
    client: text().notNull(),
    phone: text().notNull(),
    model: text().notNull(),
    plate: text().notNull(),
    date: date('day').notNull(),
    start: text('start_at').notNull(),
    end: text('end_at').notNull(),
    bay: integer().notNull(),
    master: integer().notNull(),
    service: integer().notNull(),
    status: integer().notNull().default(0),
    paid: boolean().notNull().default(false),
    price: integer().notNull(),
    note: text().notNull().default(''),
  },
  (t) => [primaryKey({ columns: [t.guestId, t.id] })],
)

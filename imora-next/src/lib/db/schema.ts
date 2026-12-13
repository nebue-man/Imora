// Database tables (Neon Postgres via Drizzle). Mirrors src/lib/services/types.ts.
// Relative imports with .ts so the setup scripts can run under plain Node.
import { boolean, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from 'drizzle-orm/pg-core'
import type { DiscountTarget, ServiceSlug } from '../services/types.ts'

export const services = pgTable('services', {
  slug: text('slug').$type<ServiceSlug>().primaryKey(),
  name: text('name').notNull(),
  summary: text('summary').notNull(),
  description: text('description').notNull(),
  coverImage: text('cover_image').notNull(),
  sort: integer('sort').notNull().default(0),
})

export const subServices = pgTable('sub_services', {
  id: text('id').primaryKey(),
  service: text('service').$type<ServiceSlug>().notNull().references(() => services.slug),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  inclusions: jsonb('inclusions').$type<string[]>().notNull().default([]),
  price: integer('price').notNull(),
  repeatable: boolean('repeatable').notNull().default(false),
  visible: boolean('visible').notNull().default(true),
  sort: integer('sort').notNull().default(0),
})

export const packages = pgTable('packages', {
  id: text('id').primaryKey(),
  service: text('service').$type<ServiceSlug>().notNull().references(() => services.slug),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  inclusions: jsonb('inclusions').$type<string[]>().notNull().default([]),
  price: integer('price').notNull(),
  image: text('image'),
  visible: boolean('visible').notNull().default(true),
  sort: integer('sort').notNull().default(0),
})

// A Sub-service can't be deleted while a Package still contains it (restrict).
export const packageItems = pgTable(
  'package_items',
  {
    packageId: text('package_id').notNull().references(() => packages.id, { onDelete: 'cascade' }),
    subServiceId: text('sub_service_id').notNull().references(() => subServices.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull().default(1),
    sort: integer('sort').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.packageId, t.subServiceId] })],
)

export const discounts = pgTable('discounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind').$type<'percent' | 'amount'>().notNull(),
  value: integer('value').notNull(),
  target: jsonb('target').$type<DiscountTarget>().notNull(),
  startsOn: text('starts_on'),
  endsOn: text('ends_on'),
  visible: boolean('visible').notNull().default(true),
})

export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
})

/** Only a hash of the session token is stored; the token itself lives in the cookie. */
export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  adminId: integer('admin_id').notNull().references(() => admins.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

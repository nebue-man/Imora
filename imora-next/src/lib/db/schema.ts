// Database tables (Neon Postgres via Drizzle). Mirrors src/lib/services/types.ts.
// Relative imports with .ts so the setup scripts can run under plain Node.
import { sql } from 'drizzle-orm'
import { bigint, boolean, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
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

// ── Members (see docs/members-points-plan.md, ADR 0002) ────────────────────
// The four member_* tables follow the shape Better Auth expects; the names keep
// them apart from the Admin's own `admins` and `sessions`.

export const members = pgTable('members', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** Digits with country code (src/lib/members/phone.ts). Only the Shop owner changes it after joining. */
  phone: text('phone').notNull().unique(),
  /** Ticked "Send me offers". */
  offers: boolean('offers').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const memberSessions = pgTable('member_sessions', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Holds the password hash (providerId "credential"). */
export const memberAccounts = pgTable('member_accounts', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Confirm-email and reset-password tokens. */
export const memberVerifications = pgTable('member_verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Sign-in and sign-up attempt counts, shared by every server instance. */
export const memberRateLimits = pgTable('member_rate_limits', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})

/**
 * A Member's Points history: every change is one row, and the balance is the sum.
 * Stage 1 only writes the Welcome reward.
 */
export const pointsEntries = pgTable(
  'points_entries',
  {
    id: serial('id').primaryKey(),
    memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'welcome'>().notNull(),
    points: integer('points').notNull(),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // One Welcome reward per Member, even if two confirmations race.
  (t) => [uniqueIndex('points_entries_one_welcome').on(t.memberId).where(sql`${t.kind} = 'welcome'`)],
)

/**
 * One-way fingerprints of every email and phone that earned (or was seen with)
 * a Welcome reward. Kept after an account is deleted; never the details themselves.
 */
export const welcomeFingerprints = pgTable('welcome_fingerprints', {
  fingerprint: text('fingerprint').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

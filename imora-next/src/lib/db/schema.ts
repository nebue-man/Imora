// Database tables (Neon Postgres via Drizzle). Mirrors src/lib/services/types.ts.
// Relative imports with .ts so the setup scripts can run under plain Node.
import { sql } from 'drizzle-orm'
import { type AnyPgColumn, bigint, boolean, check, date, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import type { BookingItem } from '../bookings/record.ts'
import type { BookingSource, BookingState } from '../bookings/rules.ts'
import type { SlotState } from '../calendar/rules.ts'
import type { PickedReward } from '../rewards/rules.ts'
import type { DiscountTarget, ServiceSlug } from '../services/types.ts'
import type { CoverFocus, SpaceSlug } from '../spaces/types.ts'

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

/** The studio's four Spaces. Fixed, like the six Services: the owner edits what is in each. */
export const spaces = pgTable('spaces', {
  slug: text('slug').$type<SpaceSlug>().primaryKey(),
  name: text('name').notNull(),
  summary: text('summary').notNull(),
  description: text('description').notNull(),
  /** Links, the cover first. */
  photos: jsonb('photos').$type<string[]>().notNull(),
  coverFocus: text('cover_focus').$type<CoverFocus>().notNull().default('center'),
  inclusions: jsonb('inclusions').$type<string[]>().notNull().default([]),
  hourlyPrice: integer('hourly_price').notNull(),
  sort: integer('sort').notNull().default(0),
})

export const studioPackages = pgTable('studio_packages', {
  id: text('id').primaryKey(),
  space: text('space').$type<SpaceSlug>().notNull().references(() => spaces.slug),
  name: text('name').notNull(),
  hours: integer('hours').notNull(),
  inclusions: jsonb('inclusions').$type<string[]>().notNull().default([]),
  price: integer('price').notNull(),
  visible: boolean('visible').notNull().default(true),
})

// ── Studio calendar (docs/adr/0003) ────────────────────────────────────────

/** One row, for all four Spaces. The migration puts it there. */
export const openingHours = pgTable(
  'opening_hours',
  { id: integer('id').primaryKey().default(1), opens: integer('opens').notNull(), closes: integer('closes').notNull() },
  (t) => [check('opening_hours_one_row', sql`${t.id} = 1`)],
)

export const closedDays = pgTable('closed_days', {
  day: date('day', { mode: 'string' }).primaryKey(),
  note: text('note').notNull().default(''),
})

/**
 * Taken time in a Space. Two constraints, written by hand in drizzle/0006_calendar.sql
 * because Drizzle can't express them, stop two Slots from overlapping and keep the gap
 * between customers (as they are since 0007_booking_slots.sql). A 'freed' Slot takes no time;
 * every other state except 'blocked' counts as a customer's.
 */
export const slots = pgTable(
  'slots',
  {
    id: serial('id').primaryKey(),
    space: text('space').$type<SpaceSlug>().notNull().references(() => spaces.slug),
    day: date('day', { mode: 'string' }).notNull(),
    startHour: integer('start_hour').notNull(),
    /** The hour it ends, not included. */
    endHour: integer('end_hour').notNull(),
    state: text('state').$type<SlotState>().notNull(),
    customerName: text('customer_name').notNull().default(''),
    phone: text('phone'),
    note: text('note').notNull().default(''),
    /** The Booking it belongs to; none for blocked time, or a phone booking added without a price. */
    bookingId: integer('booking_id').references((): AnyPgColumn => bookings.id, { onDelete: 'cascade' }),
    /** Which of that Booking's items it is (BookingItem.slotNo). */
    slotNo: integer('slot_no'),
    /** When a Hold runs out. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (t) => [
    check('slots_hours', sql`${t.startHour} >= 0 and ${t.endHour} > ${t.startHour} and ${t.endHour} <= 24`),
    index('slots_booking').on(t.bookingId),
    index('slots_day').on(t.day),
  ],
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
 * A Booking: a request for Imora's work, saved when a visitor sends their Basket
 * on WhatsApp, or added by hand by the Shop owner (docs/members-points-plan.md).
 * It stays Requested until the owner marks it Job done or Cancelled.
 */
export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    /** Shown in the WhatsApp message, e.g. "IM-7K3Q9P" (src/lib/bookings/record.ts). */
    ref: text('ref').notNull().unique(),
    source: text('source').$type<BookingSource>().notNull(),
    state: text('state').$type<BookingState>().notNull().default('requested'),
    /** The Member it belongs to. If they delete their account, the Booking stays, unlinked. */
    memberId: text('member_id').references(() => members.id, { onDelete: 'set null' }),
    /** The customer's WhatsApp number, digits with country code (src/lib/members/phone.ts). */
    phone: text('phone'),
    customerName: text('customer_name').notNull().default(''),
    /** The items, Prices and Discounts as they were when it was saved. */
    items: jsonb('items').$type<BookingItem[]>().notNull(),
    /** What the customer pays: after Discounts, and after the Reward if one is used. */
    total: integer('total').notNull(),
    /** The Reward used on it. Its Points are held while the Booking is Requested (src/lib/rewards/rules.ts). */
    reward: jsonb('reward').$type<PickedReward>(),
    /** Job done with this Member attached, even for 0 Points: it restarts their 12 months. Not so if they were attached afterwards. */
    jobCounted: boolean('job_counted').notNull().default(false),
    /** Closed by the 60-day rule rather than by the owner. */
    closedAutomatically: boolean('closed_automatically').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Last activity; Requested Bookings quiet for 60 days close themselves. */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (t) => [index('bookings_state').on(t.state, t.updatedAt), index('bookings_member').on(t.memberId), index('bookings_phone').on(t.phone)],
)

/** The Rewards on offer, set by the Shop owner in /admin. One per number of Points. */
export const rewardLevels = pgTable('reward_levels', {
  id: serial('id').primaryKey(),
  points: integer('points').notNull().unique(),
  percent: integer('percent').notNull(),
  /** The most it can take off, in LKR. */
  maxOff: integer('max_off').notNull(),
})

/** Why a Points entry exists. 'reward' is Points spent on a Reward at Job done; 'expired' is Points not used in time. */
export type PointsKind = 'welcome' | 'job' | 'adjust' | 'reward' | 'expired'

/** A Member's Points history: every change is one row, and the balance is the sum. */
export const pointsEntries = pgTable(
  'points_entries',
  {
    id: serial('id').primaryKey(),
    memberId: text('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<PointsKind>().notNull(),
    points: integer('points').notNull(),
    note: text('note').notNull().default(''),
    /** The Booking a 'job' or 'reward' entry is for. */
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // One Welcome reward per Member, even if two confirmations race.
  (t) => [
    uniqueIndex('points_entries_one_welcome').on(t.memberId).where(sql`${t.kind} = 'welcome'`),
    // One Job done entry per Booking, even if the owner double-clicks.
    uniqueIndex('points_entries_one_per_job').on(t.bookingId).where(sql`${t.kind} = 'job'`),
    // A Reward's Points are spent once per Booking.
    uniqueIndex('points_entries_one_per_reward').on(t.bookingId).where(sql`${t.kind} = 'reward'`),
  ],
)

/**
 * One-way fingerprints of every email and phone that earned (or was seen with)
 * a Welcome reward. Kept after an account is deleted; never the details themselves.
 */
export const welcomeFingerprints = pgTable('welcome_fingerprints', {
  fingerprint: text('fingerprint').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

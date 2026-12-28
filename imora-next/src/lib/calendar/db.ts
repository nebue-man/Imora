import 'server-only'
// Reading and changing the Studio calendar. The rules are in rules.ts; that two Slots
// never clash is up to the database (the constraints in drizzle/0006_calendar.sql, renewed in 0007_booking_slots.sql).
import { and, asc, between, eq, gt, gte, inArray, isNull, lte, or } from 'drizzle-orm'
import { db, hasDatabase, isOverlap, retryDeadlock } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { addDays, formatDay, todayInColombo } from '../services/day.ts'
import type { Day } from '../services/types.ts'
import { MIN_HOURS } from '../spaces/types.ts'
import { clashes, fits, GAP_HOURS, hourLabel, isCustomers, slotLabel, timeText, MAX_DAYS_AHEAD, type ClosedDay, type OpeningHours, type Slot, type SlotDetails, type StudioHours } from './rules.ts'
import type { StudioTimes } from './times.ts'

/** Why nothing was saved, for the form to show; null if it was saved. */
export type Problem = { error: string } | null

export async function studioHours(): Promise<StudioHours> {
  // As for the Catalog (services/repo.ts), local development works before a database is set up.
  if (!hasDatabase() && process.env.NODE_ENV !== 'production') return { opens: 8, closes: 20, closedDays: [] }
  const [[hours], closedDays] = await Promise.all([
    db().select({ opens: t.openingHours.opens, closes: t.openingHours.closes }).from(t.openingHours),
    db().select().from(t.closedDays).orderBy(asc(t.closedDays.day)),
  ])
  return { ...hours, closedDays }
}

export async function saveOpeningHours(value: OpeningHours): Promise<void> {
  await db().update(t.openingHours).set(value)
}

export async function closeDay(value: ClosedDay): Promise<void> {
  await db().insert(t.closedDays).values(value).onConflictDoUpdate({ target: t.closedDays.day, set: { note: value.note } })
}

export async function reopenDay(day: Day): Promise<void> {
  await db().delete(t.closedDays).where(eq(t.closedDays.day, day))
}

/** Slots that take time now. A Hold that ran out doesn't, even before anything has freed it. */
const takesTime = (now = new Date()) => or(inArray(t.slots.state, ['confirmed', 'blocked']), and(eq(t.slots.state, 'held'), gt(t.slots.expiresAt, now)))

/**
 * Frees the Holds that ran out. The database's constraints can't look at the clock, so
 * this goes first in every transaction that takes time in the calendar.
 */
export const freeLapsedHolds = (now = new Date()) =>
  db().update(t.slots).set({ state: 'freed' }).where(and(eq(t.slots.state, 'held'), lte(t.slots.expiresAt, now)))

/** Every Slot that takes time, from one day to another, both included. */
export async function slotsBetween(from: Day, to: Day): Promise<Slot[]> {
  return db().select().from(t.slots).where(and(between(t.slots.day, from, to), takesTime())).orderBy(asc(t.slots.day), asc(t.slots.startHour))
}

/** What visitors need to pick a time, for as far ahead as they can book. `except` leaves out the Slots of these Bookings. */
export async function studioTimes(now = new Date(), except: number[] = []): Promise<StudioTimes> {
  const today = todayInColombo(now)
  const [studio, slots] = await Promise.all([studioHours(), hasDatabase() ? slotsBetween(today, addDays(today, MAX_DAYS_AHEAD)) : []])
  return {
    ...studio,
    // Only the times: no names, numbers or notes.
    closedDays: studio.closedDays.map(({ day }) => ({ day, note: '' })),
    taken: slots.filter((s) => !s.bookingId || !except.includes(s.bookingId)).map(({ space, day, startHour, endHour, state }) => ({ space, day, startHour, endHour, state })),
  }
}

/** Customers' Slots from today on that no longer fit, after the opening hours changed or a day was closed. */
export async function slotsThatDontFit(studio: StudioHours, today: Day): Promise<Slot[]> {
  const ahead = await db().select().from(t.slots).where(and(gte(t.slots.day, today), takesTime())).orderBy(asc(t.slots.day), asc(t.slots.startHour))
  return ahead.filter((s) => isCustomers(s) && !fits(s, studio))
}

export async function getSlot(id: number): Promise<Slot | null> {
  const [row] = await db().select().from(t.slots).where(eq(t.slots.id, id))
  return row ?? null
}

/** Adds a Slot, or changes one. Its state stays what it was: only Confirming, Cancelling and time change that. */
export async function saveSlot(id: number | null, value: SlotDetails): Promise<Problem> {
  const { space, day, startHour, endHour, state, customerName, phone, note } = value
  const details = { space, day, startHour, endHour, customerName, phone, note }
  const save = () =>
    id
      ? db().update(t.slots).set(details).where(eq(t.slots.id, id)).returning({ id: t.slots.id })
      : db().insert(t.slots).values({ ...details, state }).returning({ id: t.slots.id })
  try {
    const [, rows] = await retryDeadlock(() => db().batch([freeLapsedHolds(), save()]))
    return rows.length ? null : { error: 'This was removed in the meantime. Go back and add it again.' }
  } catch (e) {
    if (isOverlap(e)) return { error: (await whatIsThere(id, value)) ?? JUST_TAKEN }
    throw e
  }
}

/** When whatever was in the way has gone again. */
export const JUST_TAKEN = 'That time was taken a moment ago. Try again.'

/** What a Slot clashes with, if anything, for the Shop owner. It names customers, so visitors must never see it. */
export async function whatIsThere(id: number | null, value: SlotDetails): Promise<string | null> {
  const sameDay = await db().select().from(t.slots).where(and(eq(t.slots.space, value.space), eq(t.slots.day, value.day), takesTime())).orderBy(asc(t.slots.startHour))
  const other = sameDay.find((s) => s.id !== id && clashes(s, value))
  if (!other) return null
  const taken = `Already taken on ${formatDay(value.day)}: ${slotLabel(other)}, ${timeText(other)}.`
  if (!isCustomers(other) || !isCustomers(value)) return taken
  const { opens, closes } = await studioHours()
  const before = other.startHour - GAP_HOURS
  const after = other.endHour + GAP_HOURS
  const why = `${taken} Customers need 30 minutes in between`
  if (value.startHour < other.startHour && before - opens >= MIN_HOURS) return `${why}, so this one must end by ${hourLabel(before)}.`
  if (value.startHour >= other.startHour && closes - after >= MIN_HOURS) return `${why}, so this one must start at ${hourLabel(after)} or later.`
  return `${why}.`
}

/** For Slots without a Booking; the others are removed from theirs (bookings/slots.ts). */
export async function removeSlot(id: number): Promise<void> {
  await db().delete(t.slots).where(and(eq(t.slots.id, id), isNull(t.slots.bookingId)))
}

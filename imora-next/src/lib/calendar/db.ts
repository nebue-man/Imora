import 'server-only'
// Reading and changing the Studio calendar. The rules are in rules.ts; that two Slots
// never clash is up to the database (the constraints in drizzle/0006_calendar.sql).
import { and, asc, between, eq, gte } from 'drizzle-orm'
import { db, hasDatabase, isDeadlock, isOverlap } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { formatDay } from '../services/day.ts'
import type { Day } from '../services/types.ts'
import { MIN_HOURS } from '../spaces/types.ts'
import { clashes, fits, GAP_HOURS, hourLabel, isCustomers, slotLabel, timeText, type ClosedDay, type OpeningHours, type Slot, type StudioHours } from './rules.ts'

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

/** Every Slot from one day to another, both included. */
export async function slotsBetween(from: Day, to: Day): Promise<Slot[]> {
  return db().select().from(t.slots).where(between(t.slots.day, from, to)).orderBy(asc(t.slots.day), asc(t.slots.startHour))
}

/** Customers' Slots from today on that no longer fit, after the opening hours changed or a day was closed. */
export async function slotsThatDontFit(studio: StudioHours, today: Day): Promise<Slot[]> {
  const ahead = await db().select().from(t.slots).where(gte(t.slots.day, today)).orderBy(asc(t.slots.day), asc(t.slots.startHour))
  return ahead.filter((s) => isCustomers(s) && !fits(s, studio))
}

export async function getSlot(id: number): Promise<Slot | null> {
  const [row] = await db().select().from(t.slots).where(eq(t.slots.id, id))
  return row ?? null
}

export async function saveSlot(id: number | null, value: Omit<Slot, 'id'>): Promise<Problem> {
  for (let attempt = 1; ; attempt++) {
    try {
      if (!id) {
        await db().insert(t.slots).values(value)
        return null
      }
      const rows = await db().update(t.slots).set(value).where(eq(t.slots.id, id)).returning({ id: t.slots.id })
      return rows.length ? null : { error: 'This was removed in the meantime. Go back and add it again.' }
    } catch (e) {
      if (isOverlap(e)) return { error: await whatIsThere(id, value) }
      // Two clashing Slots sent at the same moment can wait on each other; Postgres then stops one, which tries again.
      if (!isDeadlock(e) || attempt === 3) throw e
    }
  }
}

async function whatIsThere(id: number | null, value: Omit<Slot, 'id'>): Promise<string> {
  const sameDay = await db().select().from(t.slots).where(and(eq(t.slots.space, value.space), eq(t.slots.day, value.day))).orderBy(asc(t.slots.startHour))
  const other = sameDay.find((s) => s.id !== id && clashes(s, value))
  if (!other) return 'That time was taken a moment ago. Try again.'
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

export async function removeSlot(id: number): Promise<void> {
  await db().delete(t.slots).where(eq(t.slots.id, id))
}

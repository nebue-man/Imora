import 'server-only'
// The Slots a Booking keeps: taking a Hold when a Basket is sent, and the Shop owner's
// Confirm, move and remove (docs/studio-spaces-plan.md, "Booking a Slot").
import { and, asc, eq, exists, inArray, isNotNull, isNull, not, notExists, sql } from 'drizzle-orm'
import { freeLapsedHolds, JUST_TAKEN, saveSlot, studioTimes, whatIsThere } from '../calendar/db.ts'
import { formatDay } from '../services/day.ts'
import type { Slot, SlotDetails, SlotTime } from '../calendar/rules.ts'
import { canBook, HOLD_HOURS, HOUR_MS, MAX_HOLDS } from '../calendar/times.ts'
import { db, isOverlap, isShortOfPoints, isStoppedByGuard, isUniqueViolation, retryDeadlock } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { enoughPoints, lockMember } from '../points/ledger.ts'
import { rewardFor, totalAfter, type PickedReward } from '../rewards/rules.ts'
import { newBookingRef, type BookingItem, type BookingSlot } from './record.ts'
import { CHANGED, slotsStatus, slotStatus, type ChangeResult } from './rules.ts'
import type { HoldStanding } from './send.ts'
import { freeSlotsOfCancelled } from './stale.ts'
import type { Contact } from './validate.ts'

export interface HoldRequest extends Contact {
  ref: string
  memberId: string | null
  items: BookingItem[]
  /** Before the Reward. */
  total: number
  /** For a Member. Its Points are held together with the Slots, or nothing is. */
  reward?: PickedReward | null
  slots: BookingSlot[]
  /** What the same Basket was sent as before it was changed. Those Bookings make way for this one. */
  replaces: string[]
}

export type HoldResult =
  | { ok: true; id: number; heldUntil: Date }
  /** Which Slots can't be had, by their number in the Booking. */
  | { ok: false; reason: 'taken'; slotNos: number[] }
  | { ok: false; reason: 'tooMany' }
  /** The Member hasn't enough Points free for the Reward. */
  | { ok: false; reason: 'reward' }
  /** The owner Confirmed this Booking, so it can't be changed or replaced from the Basket. */
  | { ok: false; reason: 'confirmed'; ref: string }

export async function slotsOfBookings(ids: number[]): Promise<Slot[]> {
  if (ids.length === 0) return []
  return db().select().from(t.slots).where(inArray(t.slots.bookingId, ids)).orderBy(asc(t.slots.day), asc(t.slots.startHour))
}

const bookingByRef = (ref: string) => sql<number>`(select ${t.bookings.id} from ${t.bookings} where ${t.bookings.ref} = ${ref})`

const confirmedSlotOf = () =>
  db().select({ one: sql`1` }).from(t.slots).where(and(eq(t.slots.bookingId, t.bookings.id), eq(t.slots.state, 'confirmed')))

/** A Booking can only make way while the owner hasn't Confirmed any of it. */
const canMakeWay = (refs: string[]) =>
  and(inArray(t.bookings.ref, refs), eq(t.bookings.source, 'basket'), eq(t.bookings.state, 'requested'), notExists(confirmedSlotOf()))

/**
 * Cancels the Bookings a changed Basket replaces; goes in the same transaction as the new one.
 * Locking them is a statement of its own, so the next one sees a Confirm that got in just before.
 */
export const makeWay = (refs: string[], now: Date) => [
  db().select({ id: t.bookings.id }).from(t.bookings).where(inArray(t.bookings.ref, refs)).orderBy(asc(t.bookings.id)).for('update'),
  db().update(t.bookings).set({ state: 'cancelled', cancelledAt: now }).where(canMakeWay(refs)),
  freeSlotsOfCancelled(),
] as const

/** Which of these Bookings the owner has Confirmed. */
export const confirmedAmong = (refs: string[]) =>
  db().select({ ref: t.bookings.ref }).from(t.bookings).where(and(inArray(t.bookings.ref, refs), exists(confirmedSlotOf())))

/** Slots a visitor can't have now, including any that clash with another one in the same Booking. */
async function gone(slots: BookingSlot[], now: Date, except: number[]): Promise<number[]> {
  const times = await studioTimes(now, except)
  const taken = [...times.taken]
  return slots.flatMap((s) => {
    if (!canBook(s, { ...times, taken }, now)) return [s.slotNo]
    taken.push({ ...s, state: 'held' })
    return []
  })
}

/** Where a Booking sent from the Basket stands now, for the browser that sent it. Its reference is the proof. */
export async function holdStanding(ref: string, now = new Date()): Promise<HoldStanding> {
  const [booking] = await db().select({ id: t.bookings.id, state: t.bookings.state }).from(t.bookings).where(eq(t.bookings.ref, ref))
  if (!booking || booking.state === 'cancelled') return { state: 'closed' }
  const slots = await slotsOfBookings([booking.id])
  const times = slots.map(({ space, day, startHour, endHour }) => ({ space, day, startHour, endHour }))
  if (booking.state === 'done') return { state: 'confirmed', times }
  const state = slotsStatus(booking.state, slots, now)
  if (state === 'confirmed') return { state, times }
  if (state !== 'held') return { state: 'ranOut' }
  return { state, until: slots.find((s) => s.expiresAt)!.expiresAt!.toISOString(), times }
}

/** What a Booking already on record holds: the same Basket sent again, or an answer that got lost on the way. */
export async function heldAlready(ref: string, now = new Date()): Promise<HoldResult | null> {
  const [booking] = await db().select({ id: t.bookings.id }).from(t.bookings).where(eq(t.bookings.ref, ref))
  if (!booking) return null
  const slots = await slotsOfBookings([booking.id])
  const standing = await holdStanding(ref, now)
  if (standing.state === 'confirmed') return { ok: false, reason: 'confirmed', ref }
  if (standing.state !== 'held') return { ok: false, reason: 'taken', slotNos: slots.map((s) => s.slotNo!) }
  return { ok: true, id: booking.id, heldUntil: new Date(standing.until) }
}

/**
 * Saves a Basket Booking and holds its Slots, all of them or nothing. Everything is one
 * transaction, so a Booking is never saved without its Slots, and the constraints on
 * `slots` decide who gets a time that two people send at the same moment.
 */
export async function holdSlots(b: HoldRequest): Promise<HoldResult> {
  const now = new Date()
  const already = await heldAlready(b.ref, now)
  if (already) return already

  const [confirmed] = await confirmedAmong(b.replaces)
  if (confirmed) return { ok: false, reason: 'confirmed', ref: confirmed.ref }
  const old = (await db().select({ id: t.bookings.id }).from(t.bookings).where(canMakeWay(b.replaces))).map((o) => o.id)
  const lost = await gone(b.slots, now, old)
  if (lost.length) return { ok: false, reason: 'taken', slotNos: lost }

  const heldUntil = new Date(now.getTime() + HOLD_HOURS * HOUR_MS)
  const d = db()
  const pointsToHold = b.memberId && b.reward ? { memberId: b.memberId, points: b.reward.points } : null
  try {
    await retryDeadlock(() => d.batch([
      // One at a time per phone number, so Holds sent at the same moment are all counted.
      d.execute(sql`select pg_advisory_xact_lock(hashtext(${b.phone}))`),
      ...(pointsToHold ? [lockMember(pointsToHold.memberId)] : []),
      freeLapsedHolds(now),
      ...makeWay(b.replaces, now),
      // Each of these divides by zero to stop the transaction (isStoppedByGuard): one of them was
      // Confirmed a moment ago, or this is over the limit.
      d.execute(sql`select 1 / (case when exists ${confirmedAmong(b.replaces)} then 0 else 1 end)`),
      d.execute(sql`select 1 / (case when count(*) + ${b.slots.length}::int <= ${MAX_HOLDS}::int then 1 else 0 end)
        from ${t.slots} where ${t.slots.state} = 'held' and ${t.slots.phone} = ${b.phone}`),
      // After makeWay, which gives back the Points of the Bookings this one replaces.
      ...(pointsToHold ? [enoughPoints(pointsToHold.memberId, pointsToHold.points)] : []),
      d.insert(t.bookings).values({
        source: 'basket', ref: b.ref, memberId: b.memberId, phone: b.phone, customerName: b.name, items: b.items,
        reward: b.reward ?? null, total: totalAfter(b.total, b.reward),
      }),
      d.insert(t.slots).values(b.slots.map((s) => ({
        ...s, state: 'held' as const, customerName: b.name, phone: b.phone, bookingId: bookingByRef(b.ref), expiresAt: heldUntil,
      }))),
    ]))
  } catch (e) {
    // Sent twice at the same moment: the other one saved it, maybe with the last Points or within the limit.
    const saved = isShortOfPoints(e) || isStoppedByGuard(e) || isUniqueViolation(e) ? await heldAlready(b.ref, now) : null
    if (saved) return saved
    if (isShortOfPoints(e)) return { ok: false, reason: 'reward' }
    if (isStoppedByGuard(e)) {
      const [justConfirmed] = await confirmedAmong(b.replaces)
      return justConfirmed ? { ok: false, reason: 'confirmed', ref: justConfirmed.ref } : { ok: false, reason: 'tooMany' }
    }
    if (isUniqueViolation(e)) return { ok: false, reason: 'taken', slotNos: [] }
    if (!isOverlap(e)) throw e
    const slotNos = await gone(b.slots, new Date(), old)
    return { ok: false, reason: 'taken', slotNos: slotNos.length ? slotNos : b.slots.map((s) => s.slotNo) }
  }
  const [saved] = await db().select({ id: t.bookings.id }).from(t.bookings).where(eq(t.bookings.ref, b.ref))
  return { ok: true, id: saved.id, heldUntil }
}

const isRequested = (id: number) => and(eq(t.bookings.id, id), eq(t.bookings.state, 'requested'))
const whileRequested = (id: number) => exists(db().select({ one: sql`1` }).from(t.bookings).where(isRequested(id)))

/** Changing the Booking first locks it, so a Cancel at the same moment waits its turn, or this does. */
const touch = (id: number) => db().update(t.bookings).set({ updatedAt: new Date() }).where(isRequested(id)).returning({ id: t.bookings.id })

/** Agrees every Slot of a Booking, also after its Hold ran out if the time is still free. */
export async function confirmBooking(id: number): Promise<ChangeResult> {
  const d = db()
  try {
    const [, booking, slots] = await retryDeadlock(() => d.batch([
      freeLapsedHolds(),
      touch(id),
      d.update(t.slots).set({ state: 'confirmed', expiresAt: null })
        .where(and(eq(t.slots.bookingId, id), inArray(t.slots.state, ['held', 'freed']), whileRequested(id)))
        .returning({ id: t.slots.id }),
    ]))
    if (booking.length === 0 || slots.length === 0) return CHANGED
    return { ok: true, message: 'Confirmed. The time is theirs. Tell them on WhatsApp.' }
  } catch (e) {
    if (!isOverlap(e)) throw e
    return { ok: false, error: `${await clashOf(id)} Move it to another time or remove it, then Confirm.` }
  }
}

async function clashOf(bookingId: number): Promise<string> {
  for (const s of await slotsOfBookings([bookingId])) {
    const clash = await whatIsThere(s.id, { ...s, state: 'confirmed' })
    if (clash) return clash
  }
  return JUST_TAKEN
}

/** Moves a Booking's Slot. Its Space and length stay, because its price was agreed for those. */
export async function moveSlot(slot: Slot & { bookingId: number }, to: Pick<SlotTime, 'day' | 'startHour'> & { note: string }): Promise<ChangeResult> {
  const [booking] = await touch(slot.bookingId)
  if (!booking) return CHANGED
  const moved = { ...slot, ...to, endHour: to.startHour + slot.endHour - slot.startHour }
  // The database lets a Slot whose Hold ran out go anywhere, because it takes no time until it is Confirmed.
  const ranOut = slotStatus(slot, new Date()) === 'ranOut'
  const clash = ranOut ? await whatIsThere(slot.id, moved) : null
  if (clash) return { ok: false, error: clash }
  const problem = await saveSlot(slot.id, moved)
  if (problem) return { ok: false, error: problem.error }
  return { ok: true, message: `Moved to ${formatDay(to.day)}. ${ranOut ? 'Its Hold ran out, so Confirm it to keep the time.' : 'Tell the customer.'}` }
}

/** Takes one Space out of a Booking: its Slot is free again, and the total goes down by its price. */
export async function removeSlotFromBooking(slotId: number): Promise<ChangeResult> {
  const [row] = await db().select({ slot: t.slots, booking: t.bookings }).from(t.slots).innerJoin(t.bookings, eq(t.slots.bookingId, t.bookings.id)).where(eq(t.slots.id, slotId))
  if (!row || row.booking.state !== 'requested') return CHANGED
  const { slot, booking: b } = row
  const items = b.items.filter((i) => i.slotNo !== slot.slotNo)
  if (items.length === 0) return { ok: false, error: 'There is nothing else in this Booking. Cancel the Booking instead.' }
  const total = items.reduce((sum, i) => sum + (i.final ?? 0), 0)
  const off = b.reward ? rewardFor({ id: 0, ...b.reward }, total).off : 0
  // With only Services left there is nothing to take off, so the Reward goes and its Points are free again.
  const reward = b.reward && off > 0 ? { ...b.reward, off } : null

  const stillThere = sql`${t.bookings.items} @> ${JSON.stringify([{ slotNo: slot.slotNo }])}::jsonb`
  const d = db()
  const [updated] = await d.batch([
    d.update(t.bookings).set({ items, reward, total: totalAfter(total, reward), updatedAt: new Date() })
      // Only if nothing it was worked out from has changed: two removed at once, or a Reward added.
      .where(and(isRequested(b.id), stillThere, eq(t.bookings.total, b.total), b.reward ? isNotNull(t.bookings.reward) : isNull(t.bookings.reward)))
      .returning({ id: t.bookings.id }),
    d.delete(t.slots).where(and(eq(t.slots.id, slotId), exists(d.select({ one: sql`1` }).from(t.bookings).where(and(eq(t.bookings.id, b.id), not(stillThere)))))),
  ])
  return updated.length ? { ok: true, message: 'Removed. The time is free again, and the total is lower.' } : CHANGED
}

/** A phone booking with an agreed price: a Confirmed Slot and its Booking, so the job can earn Points. */
export async function bookByPhone(slot: SlotDetails, item: Pick<BookingItem, 'name'>, price: number): Promise<{ error: string } | null> {
  const d = db()
  const ref = newBookingRef()
  const items = [{ name: item.name, quantity: 1, original: price, final: price, discount: null, slotNo: 1 }]
  try {
    await retryDeadlock(() => d.batch([
      freeLapsedHolds(),
      d.insert(t.bookings).values({ source: 'admin', ref, phone: slot.phone, customerName: slot.customerName, items, total: price }),
      d.insert(t.slots).values({ ...slot, slotNo: 1, bookingId: bookingByRef(ref) }),
    ]))
    return null
  } catch (e) {
    if (isOverlap(e)) return { error: (await whatIsThere(null, slot)) ?? JUST_TAKEN }
    throw e
  }
}

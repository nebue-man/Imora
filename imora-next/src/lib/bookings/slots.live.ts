// Holds taken, Confirmed and Cancelled at the same moment, on a real Neon database: the
// in-process one used by `npm test` handles one request at a time, so it can't prove these.
// Run with `npm run test:live`. Preview database only; everything it adds is removed.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq, inArray } from 'drizzle-orm'
import { slotsBetween } from '../calendar/db.ts'
import { db } from '../db/client.ts'
import { bookings, slots } from '../db/schema.ts'
import { onlyOnPreview } from '../db/testing.ts'
import { addDays, todayInColombo } from '../services/day.ts'
import { cancelBookingById, getBooking } from './db.ts'
import { newBookingRef } from './record.ts'
import { confirmBooking, holdSlots, type HoldRequest } from './slots.ts'

onlyOnPreview()

const NAME = 'live-test-hold'
const DAY = addDays(todayInColombo(), 88)
let phones = 0
const request = (startHour: number, phone = `0000${Date.now()}${phones++}`): HoldRequest => ({
  ref: newBookingRef(), name: NAME, phone, memberId: null, replaces: [], total: 1,
  items: [{ name: 'x', quantity: 1, original: 1, final: 1, discount: null, slotNo: 1 }],
  slots: [{ space: 'audio-studio', day: DAY, startHour, endHour: startHour + 2, slotNo: 1 }],
})
const clear = async () => { await db().delete(bookings).where(eq(bookings.customerName, NAME)) } // its Slots go with it
const mine = async () => (await slotsBetween(DAY, DAY)).filter((s) => s.customerName === NAME)

before(clear)
beforeEach(clear)
after(clear)

test('one time, five customers at once: one gets the Hold, and only that Booking is saved', async () => {
  for (let round = 0; round < 3; round++) {
    await clear()
    const results = await Promise.all(Array.from({ length: 5 }, () => holdSlots(request(10))))
    assert.equal(results.filter((r) => r.ok).length, 1)
    assert.ok(results.every((r) => r.ok || r.reason === 'taken'), JSON.stringify(results))
    assert.equal((await mine()).length, 1)
    assert.equal((await db().select().from(bookings).where(eq(bookings.customerName, NAME))).length, 1)
  }
})

test('five Holds at once from one number: no more than 3 are kept', async () => {
  const phone = `0000${Date.now()}`
  const spaces = ['infinity-room', 'audio-studio', 'podcast-space', 'color-wall'] as const
  const requests = [8, 11, 14, 17, 8].map((h, i) => {
    const r = request(h, phone)
    return { ...r, slots: [{ ...r.slots[0], space: spaces[i % 4] }] }
  })
  const results = await Promise.all(requests.map(holdSlots))
  assert.equal(results.filter((r) => r.ok).length, 3, JSON.stringify(results))
  assert.equal((await mine()).length, 3)
})

test('the same Booking sent twice at once is saved once, and both are told it is held', async () => {
  const r = request(10)
  const results = await Promise.all([holdSlots(r), holdSlots(r)])
  assert.ok(results.every((x) => x.ok), JSON.stringify(results))
  assert.equal((await mine()).length, 1)
})

test('Confirm and Cancel at the same moment: a Cancelled Booking never keeps its time', async () => {
  for (let round = 0; round < 4; round++) {
    await clear()
    const hold = await holdSlots(request(10))
    assert.ok(hold.ok && hold.id)
    const id = hold.id
    const both = [() => confirmBooking(id), () => cancelBookingById(id)]
    await Promise.all((round % 2 ? both.reverse() : both).map((run) => run()))
    assert.equal((await getBooking(id))!.booking.state, 'cancelled')
    assert.deepEqual(await mine(), [])
  }
})

test('a Hold that ran out, Confirmed as someone else takes the time: one of them has it', async () => {
  for (let round = 0; round < 3; round++) {
    await clear()
    const hold = await holdSlots(request(10))
    assert.ok(hold.ok && hold.id)
    await db().update(slots).set({ expiresAt: new Date(Date.now() - 1000) }).where(inArray(slots.bookingId, [hold.id]))
    const [confirmed, taken] = await Promise.all([confirmBooking(hold.id), holdSlots(request(11))])
    assert.notEqual(confirmed.ok, taken.ok)
    assert.equal((await mine()).length, 1)
  }
})

test('Confirm as the customer changes their Basket: a Confirmed Booking is never undone', async () => {
  for (let round = 0; round < 6; round++) {
    await clear()
    const first = request(10)
    const hold = await holdSlots(first)
    assert.ok(hold.ok && hold.id)
    const id = hold.id
    const change = () => holdSlots({ ...request(14, first.phone), replaces: [first.ref] })
    const confirm = () => confirmBooking(id)
    const [a, b] = await Promise.all(round % 2 ? [confirm(), change()] : [change(), confirm()].reverse())
    assert.notEqual(a.ok, b.ok, JSON.stringify([a, b]))
    const state = (await getBooking(id))!.booking.state
    assert.equal(state, a.ok ? 'requested' : 'cancelled')
    assert.deepEqual((await mine()).map((s) => [s.startHour, s.state]), a.ok ? [[10, 'confirmed']] : [[14, 'held']])
  }
})

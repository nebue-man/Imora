import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { closeDay, getSlot, saveSlot, slotsBetween, studioTimes } from '../calendar/db.ts'
import type { SlotDetails, SlotTime } from '../calendar/rules.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { addMember, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { adjustPoints, applyRewardToBooking, pointsOf } from '../points/ledger.ts'
import { addDays, todayInColombo } from '../services/day.ts'
import { spaces } from '../spaces/catalog.ts'
import { cancelBookingById, createBooking, getBooking, listBookings, markBookingDone } from './db.ts'
import { slotsStatus } from './rules.ts'
import { bookByPhone, confirmBooking, holdSlots, holdStanding, moveSlot, removeSlotFromBooking, type HoldRequest } from './slots.ts'

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await db().insert(t.spaces).values(spaces)
})

const DAY = addDays(todayInColombo(), 10)
const PHONE = '94771234567'
const at = (startHour: number, endHour: number, over: Partial<SlotTime> = {}): SlotTime => ({ space: 'color-wall', day: DAY, startHour, endHour, ...over })
const PRICE = 10000
let n = 0
/** A Basket with these times in it, LKR 10,000 each. */
const request = (times: SlotTime[], over: Partial<HoldRequest> = {}): HoldRequest => ({
  ref: `IM-TEST${String(n++).padStart(2, '0')}`, name: 'Nimal', phone: PHONE, memberId: null, replaces: [],
  items: times.map((_, i) => ({ name: `Hire ${i + 1}`, quantity: 1, original: PRICE, final: PRICE, discount: null, slotNo: i + 1 })),
  total: times.length * PRICE,
  slots: times.map((time, i) => ({ ...time, slotNo: i + 1 })),
  ...over,
})
async function hold(times: SlotTime[], over?: Partial<HoldRequest>): Promise<number> {
  const r = await holdSlots(request(times, over))
  assert.ok(r.ok && r.id, JSON.stringify(r))
  return r.id
}
/** Another customer, by default one with their own number. */
const other = (times: SlotTime[]) => holdSlots(request(times, { name: 'Kamala', phone: '94779999999' }))
const onDay = async (day = DAY) => (await slotsBetween(day, day)).map((s) => [s.startHour, s.endHour, s.state])
const look = async (id: number) => (await getBooking(id))!
const status = async (id: number) => look(id).then(({ booking, slots }) => slotsStatus(booking.state, slots, new Date()))
const byPhone = (startHour: number, endHour: number): SlotDetails => ({ ...at(startHour, endHour), state: 'confirmed', customerName: 'Saman', phone: null, note: '' })

test('sending a Basket saves the Booking and holds its Slots for 24 hours', async () => {
  const id = await hold([at(10, 12), at(14, 16)])
  const { booking, slots } = await look(id)
  assert.deepEqual([booking.state, booking.customerName, booking.phone, booking.total], ['requested', 'Nimal', PHONE, 20000])
  assert.deepEqual(slots.map((s) => [s.state, s.slotNo, s.customerName]), [['held', 1, 'Nimal'], ['held', 2, 'Nimal']])
  const hours = (slots[0].expiresAt!.getTime() - Date.now()) / 3_600_000
  assert.ok(hours > 23.9 && hours <= 24)
  assert.equal(await status(id), 'held')
})

test('a held time is refused to the next customer, who is told which one, and nothing of theirs is saved', async () => {
  await hold([at(10, 12)])
  assert.deepEqual(await other([at(16, 18), at(11, 13)]), { ok: false, reason: 'taken', slotNos: [2] })
  assert.deepEqual(await onDay(), [[10, 12, 'held']])
  assert.equal((await listBookings('all')).length, 1)
})

test('visitors can’t hold a time too soon, too far ahead, outside opening hours or on a closed day', async () => {
  await closeDay({ day: addDays(DAY, 1), note: '' })
  const bad = [at(10, 12, { day: todayInColombo() }), at(10, 12, { day: addDays(todayInColombo(), 91) }), at(6, 8), at(10, 10), at(10, 12, { day: addDays(DAY, 1) })]
  for (const time of bad) assert.equal((await other([time])).ok, false, JSON.stringify(time))
})

test('two hires in one Basket that clash with each other are refused', async () => {
  assert.deepEqual(await other([at(10, 12), at(12, 14)]), { ok: false, reason: 'taken', slotNos: [2] })
})

test('sending the same Booking again keeps its Hold and doesn’t lengthen it', async () => {
  const r = request([at(10, 12)])
  const first = await holdSlots(r)
  const again = await holdSlots(r)
  assert.ok(first.ok && again.ok)
  assert.equal(again.heldUntil.getTime(), first.heldUntil.getTime())
  assert.equal((await listBookings('all')).length, 1)
})

test('one number has at most 3 Holds; Confirmed ones and ones that ran out don’t count', async () => {
  const id = await hold([at(8, 10), at(11, 13)])
  assert.deepEqual(await holdSlots(request([at(14, 16), at(17, 19)])), { ok: false, reason: 'tooMany' })
  await hold([at(14, 16)])
  assert.deepEqual(await holdSlots(request([at(17, 19)])), { ok: false, reason: 'tooMany' })
  assert.equal((await confirmBooking(id)).ok, true)
  await hold([at(17, 19)])
  await timePasses('24 hours')
  await hold([at(8, 10, { space: 'audio-studio' }), at(11, 13, { space: 'audio-studio' }), at(14, 16, { space: 'audio-studio' })])
})

test('a Hold runs out after 24 hours: its time is free, the Booking stays Requested', async () => {
  const id = await hold([at(10, 12)])
  await timePasses('23 hours 59 minutes')
  assert.equal(await status(id), 'held')
  await timePasses('1 minute')
  assert.equal(await status(id), 'ranOut')
  assert.deepEqual(await onDay(), [])
  assert.equal((await look(id)).booking.state, 'requested')
  assert.equal((await other([at(10, 12)])).ok, true)
})

test('a Confirmed Slot doesn’t run out', async () => {
  const id = await hold([at(10, 12)])
  assert.equal((await confirmBooking(id)).ok, true)
  await timePasses('3 days')
  assert.equal(await status(id), 'confirmed')
  assert.deepEqual(await onDay(), [[10, 12, 'confirmed']])
})

test('a Hold that ran out can still be Confirmed while its time is free', async () => {
  const id = await hold([at(10, 12)])
  await timePasses('2 days')
  // Someone else's Hold elsewhere frees it for good, not just by the clock.
  await other([at(15, 17)])
  assert.equal((await confirmBooking(id)).ok, true)
  assert.deepEqual(await onDay(), [[10, 12, 'confirmed'], [15, 17, 'held']])
})

test('if the time has gone to someone else, Confirm says who has it and changes nothing', async () => {
  const id = await hold([at(8, 10), at(11, 13)])
  await timePasses('2 days')
  await other([at(12, 14)])
  const r = await confirmBooking(id)
  assert.ok(!r.ok)
  assert.match(r.error, /Kamala, 12 noon to 2 pm/)
  assert.deepEqual(await onDay(), [[12, 14, 'held']])
  // The owner moves it, and then it can be Confirmed.
  const slot = (await look(id)).slots[1]
  assert.equal((await moveSlot({ ...slot, bookingId: id }, { day: DAY, startHour: 15, note: '' })).ok, true)
  assert.equal((await confirmBooking(id)).ok, true)
  assert.deepEqual(await onDay(), [[8, 10, 'confirmed'], [12, 14, 'held'], [15, 17, 'confirmed']])
})

test('changing a sent Basket lets its old Hold make way for the new one', async () => {
  const first = request([at(10, 12)])
  await holdSlots(first)
  const id = await hold([at(11, 13)], { replaces: [first.ref] })
  assert.deepEqual(await onDay(), [[11, 13, 'held']])
  assert.deepEqual((await listBookings('all')).map((r) => [r.booking.id === id, r.booking.state]), [[true, 'requested'], [false, 'cancelled']])
})

test('a Hold that is refused leaves the one it would have replaced alone', async () => {
  const first = request([at(10, 12)])
  await holdSlots(first)
  await other([at(14, 16)])
  assert.equal((await holdSlots(request([at(10, 12), at(14, 16)], { replaces: [first.ref] }))).ok, false)
  assert.deepEqual(await onDay(), [[10, 12, 'held'], [14, 16, 'held']])
})

test('a Confirmed Booking is never replaced', async () => {
  const first = request([at(10, 12)])
  await holdSlots(first)
  await confirmBooking((await listBookings('all'))[0].booking.id)
  assert.equal((await holdSlots(request([at(10, 12)], { replaces: [first.ref] }))).ok, false)
  assert.deepEqual(await onDay(), [[10, 12, 'confirmed']])
})

test('changing the Basket says so when the owner has Confirmed the Booking, also for another time', async () => {
  const first = request([at(10, 12)])
  const r = await holdSlots(first)
  assert.ok(r.ok && r.id)
  await confirmBooking(r.id)
  const refused = { ok: false, reason: 'confirmed', ref: first.ref }
  assert.deepEqual(await holdSlots(request([at(15, 17)], { replaces: [first.ref] })), refused)
  assert.deepEqual(await holdSlots(first), refused)
  assert.deepEqual(await onDay(), [[10, 12, 'confirmed']])
})

test('a Basket whose Space was removed replaces the held Booking too', async () => {
  const first = request([at(10, 12)])
  await holdSlots(first)
  await createBooking({ source: 'basket', ref: 'IM-ABCDEF', memberId: null, phone: null, items: [], total: 5, replaces: [first.ref] })
  assert.deepEqual(await onDay(), [])
  assert.deepEqual((await listBookings('all')).map((r) => [r.booking.ref, r.booking.state]), [['IM-ABCDEF', 'requested'], [first.ref, 'cancelled']])
})

test('a new Hold replaces one that ran out, and every earlier try whose answer got lost', async () => {
  const [first, second] = [request([at(8, 10)]), request([at(11, 13)])]
  await holdSlots(first)
  await timePasses('25 hours')
  await holdSlots(second)
  await hold([at(12, 14)], { replaces: [first.ref, second.ref, 'IM-NEVERX'] })
  assert.deepEqual(await onDay(), [[12, 14, 'held']])
  assert.equal((await listBookings('requested')).length, 1)
})

test('a replaced Booking gives its Reward’s Points back for the new one', async () => {
  const memberId = 'amal'
  await addMember(memberId, PHONE)
  await adjustPoints(memberId, 10, 'start')
  const first = request([at(8, 10)], { memberId })
  const r = await holdSlots(first)
  assert.ok(r.ok && r.id)
  assert.equal((await applyRewardToBooking(r.id, 1)).ok, true)
  const id = await hold([at(9, 11)], { memberId, replaces: [first.ref] })
  assert.equal((await applyRewardToBooking(id, 1)).ok, true)
})

test('the browser that took a Hold can ask how it stands, and hears only the times', async () => {
  const r = request([at(10, 12)])
  assert.deepEqual(await holdStanding(r.ref), { state: 'closed' })
  const id = await hold([at(10, 12)], { ref: r.ref })
  const held = await holdStanding(r.ref)
  assert.ok(held.state === 'held')
  assert.deepEqual(held.times, [at(10, 12)])
  await timePasses('25 hours')
  assert.deepEqual(await holdStanding(r.ref), { state: 'ranOut' })
  await confirmBooking(id)
  assert.deepEqual(await holdStanding(r.ref), { state: 'confirmed', times: [at(10, 12)] })
  await cancelBookingById(id)
  assert.deepEqual(await holdStanding(r.ref), { state: 'closed' })
})

test('moving a Slot whose Hold ran out never lands on another, and says it still needs Confirming', async () => {
  const id = await hold([at(10, 12)])
  await timePasses('25 hours')
  await other([at(14, 16)])
  const { slots: [slot] } = await look(id)
  const taken = await moveSlot({ ...slot, bookingId: id }, { day: DAY, startHour: 15, note: '' })
  assert.ok(!taken.ok)
  assert.match(taken.error, /Kamala/)
  const moved = await moveSlot({ ...slot, bookingId: id }, { day: DAY, startHour: 8, note: '' })
  assert.ok(moved.ok)
  assert.match(moved.message, /Confirm it to keep the time/)
})

test('Cancelling a Booking frees all its Slots, and it can’t be Confirmed any more', async () => {
  const id = await hold([at(8, 10), at(11, 13)])
  await confirmBooking(id)
  assert.equal((await cancelBookingById(id)).ok, true)
  assert.deepEqual(await onDay(), [])
  assert.equal((await confirmBooking(id)).ok, false)
  assert.deepEqual(await onDay(), [])
})

test('moving a Slot keeps its length, its Hold and its Booking, and never lands on another', async () => {
  const id = await hold([at(10, 13)])
  const { slots: [slot] } = await look(id)
  assert.equal((await moveSlot({ ...slot, bookingId: id }, { day: DAY, startHour: 15, note: 'Asked by phone' })).ok, true)
  const moved = (await getSlot(slot.id))!
  assert.deepEqual([moved.startHour, moved.endHour, moved.state, moved.note, moved.bookingId], [15, 18, 'held', 'Asked by phone', id])
  assert.equal(moved.expiresAt!.getTime(), slot.expiresAt!.getTime())
  assert.equal(await saveSlot(null, byPhone(10, 12)), null)
  assert.equal((await moveSlot({ ...moved, bookingId: id }, { day: DAY, startHour: 12, note: '' })).ok, false)
  assert.equal((await getSlot(slot.id))!.startHour, 15)
})

test('removing one Space from a Booking frees it and lowers the total; the last item can’t be removed', async () => {
  const id = await hold([at(8, 10), at(11, 13)])
  const [a, b] = (await look(id)).slots
  assert.equal((await removeSlotFromBooking(a.id)).ok, true)
  const { booking, slots } = await look(id)
  assert.deepEqual([booking.items.map((i) => i.name), booking.total, slots.map((s) => s.id)], [['Hire 2'], 10000, [b.id]])
  assert.equal((await removeSlotFromBooking(b.id)).ok, false)
  assert.deepEqual(await onDay(), [[11, 13, 'held']])
})

test('removing a Space works the Reward out again on what is left', async () => {
  await addMember('amal', PHONE)
  await adjustPoints('amal', 12, 'start')
  const id = await hold([at(8, 10), at(11, 13)], { memberId: 'amal' })
  await applyRewardToBooking(id, 1)
  assert.equal((await look(id)).booking.total, 17000)
  await removeSlotFromBooking((await look(id)).slots[0].id)
  const { booking } = await look(id)
  assert.deepEqual([booking.total, booking.reward?.off], [8500, 1500])
  assert.equal((await pointsOf('amal')).held, 10)
})

test('removing the only Space beside a Service takes the Reward off too, so its Points are free again', async () => {
  await addMember('amal', PHONE)
  await adjustPoints('amal', 12, 'start')
  const service = { name: 'Photo retouching', quantity: 4, original: null, final: null, discount: null }
  const plain = await hold([at(8, 10)], { memberId: 'amal' })
  const { booking: { items } } = await look(plain)
  const id = await hold([at(11, 13)], { memberId: 'amal', items: [...items, service] })
  assert.equal((await applyRewardToBooking(id, 1)).ok, true)
  assert.equal((await removeSlotFromBooking((await look(id)).slots[0].id)).ok, true)
  const { booking } = await look(id)
  assert.deepEqual([booking.items, booking.total, booking.reward], [[service], 0, null])
  assert.equal((await pointsOf('amal')).held, 0)
})

test('a phone booking with a price is a Confirmed Slot with a Booking that can earn Points', async () => {
  assert.equal(await bookByPhone(byPhone(10, 12), { name: 'Color Wall, 2 hours' }, 12000), null)
  const [{ booking, slots }] = await listBookings('requested')
  assert.deepEqual([booking.source, booking.total, booking.customerName, slots[0].state], ['admin', 12000, 'Saman', 'confirmed'])
  assert.match((await bookByPhone(byPhone(11, 13), { name: 'x' }, 1))?.error ?? '', /Saman/)
  assert.equal((await listBookings('all')).length, 1)
  assert.equal((await markBookingDone(booking.id, '', false)).ok, true)
})

test('a Booking with a Confirmed Slot isn’t closed by the 60-day rule before its session', async () => {
  const id = await hold([at(10, 12, { day: addDays(todayInColombo(), 5) })])
  await confirmBooking(id)
  const ranOut = await hold([at(14, 16)])
  await timePasses('61 days')
  assert.equal((await look(id)).booking.state, 'requested')
  assert.equal((await look(ranOut)).booking.state, 'cancelled')
})

test('it does close once the session is 60 days ago as well', async () => {
  const id = await hold([at(10, 12)])
  await confirmBooking(id)
  await db().update(t.slots).set({ day: addDays(todayInColombo(), -59) })
  await timePasses('61 days')
  assert.equal((await look(id)).booking.state, 'requested')
  await db().update(t.slots).set({ day: addDays(todayInColombo(), -62) })
  assert.equal((await look(id)).booking.state, 'cancelled')
})

test('visitors see which times are taken, but never by whom or why', async () => {
  await hold([at(10, 12)])
  await saveSlot(null, { ...byPhone(14, 16), state: 'blocked', customerName: '', note: 'Broken light' })
  await closeDay({ day: DAY, note: 'Family wedding' })
  const text = JSON.stringify(await studioTimes())
  assert.doesNotMatch(text, /Nimal|9477|Broken|wedding/)
  assert.deepEqual((await studioTimes()).taken.map((s) => [s.startHour, s.state]), [[10, 'held'], [14, 'blocked']])
})

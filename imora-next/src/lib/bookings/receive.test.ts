import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { addMember, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { adjustPoints, pointsOf } from '../points/ledger.ts'
import { addDays, todayInColombo } from '../services/day.ts'
import { spaces } from '../spaces/catalog.ts'
import { listBookings } from './db.ts'
import { receiveBasket } from './receive.ts'
import { confirmBooking, holdStanding } from './slots.ts'

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await db().insert(t.spaces).values(spaces)
  await setHourlyPrice(5000)
  await db().insert(t.services).values({ slug: 'post-production', name: 'Post-Production', summary: '', description: '', coverImage: '/a.jpg' })
  await db().insert(t.subServices).values({ id: 'retouch', service: 'post-production', name: 'Photo retouching', description: '', inclusions: [], price: 2500, repeatable: true, visible: true })
})

const PHONE = '94771234567'
const DAY = addDays(todayInColombo(), 10)
const setHourlyPrice = (hourlyPrice: number) => db().update(t.spaces).set({ hourlyPrice }).where(eq(t.spaces.slug, 'color-wall'))
/** Color Wall for two hours: LKR 10,000. */
const hire = (startHour: number) => ({ kind: 'spaceHour', id: 'color-wall', quantity: 1, time: { day: DAY, startHour, endHour: startHour + 2 } })
const retouching = { kind: 'subService', id: 'retouch', quantity: 4 }

/** What the first Reward level offers, as the Basket shows it. */
const TERMS = '15% off for 10 Points'

let n = 0
/** What the browser posts. */
const sent = (lines: object[], over: object = {}) => ({
  ref: `IM-TEST${String.fromCharCode(65 + Math.floor(n / 8))}${String.fromCharCode(65 + (n++ % 8))}`, lines, total: 10000, name: 'Nimal', phone: '077 123 4567', ...over,
})
const onRecord = async () => (await listBookings('all')).map(({ booking: b, slots }) => ({ ref: b.ref, state: b.state, total: b.total, reward: b.reward?.percent ?? null, slots: slots.map((s) => s.state) }))
/** Amal, with this many Points. */
async function amal(points: number) {
  const member = await addMember('amal', PHONE)
  await adjustPoints('amal', points, 'start')
  return member
}
const free = async () => (await pointsOf('amal')).available

test('a Basket with a Space is held at the total the customer saw', async () => {
  const basket = sent([hire(10), retouching])
  const answer = await receiveBasket(basket, null)
  assert.equal(answer.kind, 'held')
  assert.deepEqual(await onRecord(), [{ ref: basket.ref, state: 'requested', total: 10000, reward: null, slots: ['held'] }])
})

test('a Price that changed, up or down, holds nothing until the customer has seen the new total', async () => {
  for (const price of [6000, 4000]) {
    await setHourlyPrice(price)
    assert.deepEqual(await receiveBasket(sent([hire(10)]), null), { kind: 'prices' })
  }
  assert.deepEqual(await onRecord(), [])
  assert.equal((await receiveBasket(sent([hire(10)], { total: 8000 }), null)).kind, 'held')
})

test('a Space that is no longer offered counts as a changed total, with or without Services beside it', async () => {
  await db().delete(t.spaces)
  for (const lines of [[hire(10)], [hire(10), retouching]]) {
    assert.deepEqual(await receiveBasket(sent(lines), null), { kind: 'prices' })
  }
  assert.deepEqual(await onRecord(), [])
})

test('trying again after a lost answer finds the Hold, whatever the Price or the Reward is now', async () => {
  const member = await amal(10)
  const basket = sent([hire(10)], { reward: 1, terms: TERMS, total: 8500 })
  const first = await receiveBasket(basket, member)
  assert.equal(first.kind, 'held')
  assert.deepEqual(await receiveBasket(basket, member), first)
  await setHourlyPrice(6000)
  assert.deepEqual(await receiveBasket(basket, member), first)
  assert.deepEqual(await receiveBasket(basket, null), first)
  assert.deepEqual(await onRecord(), [{ ref: basket.ref, state: 'requested', total: 8500, reward: 15, slots: ['held'] }])
  assert.equal(await free(), 0)
})

test('a Reward that can’t be used holds nothing and leaves the earlier Hold alone', async () => {
  const member = await amal(10)
  const first = sent([hire(8)], { reward: 1, terms: TERMS, total: 8500 })
  await receiveBasket(first, member)
  const before = await onRecord()
  // Its Points are on the first Booking, which this one doesn't replace.
  assert.deepEqual(await receiveBasket(sent([hire(12)], { reward: 1, terms: TERMS, total: 8500 }), member), { kind: 'reward' })
  // Not on offer any more, and signed out.
  assert.deepEqual(await receiveBasket(sent([hire(12)], { reward: 99, total: 8500, replaces: [first.ref] }), member), { kind: 'reward' })
  assert.deepEqual(await receiveBasket(sent([hire(12)], { reward: 1, terms: TERMS, total: 8500, replaces: [first.ref] }), null), { kind: 'reward' })
  assert.deepEqual(await onRecord(), before)
})

test('a changed Basket uses the Points its earlier version held', async () => {
  const member = await amal(10)
  const first = sent([hire(8)], { reward: 1, terms: TERMS, total: 8500 })
  await receiveBasket(first, member)
  const second = sent([hire(12)], { reward: 1, terms: TERMS, total: 8500, replaces: [first.ref] })
  assert.equal((await receiveBasket(second, member)).kind, 'held')
  assert.deepEqual((await onRecord()).map((b) => [b.ref, b.state, b.reward]), [[second.ref, 'requested', 15], [first.ref, 'cancelled', 15]])
  assert.equal(await free(), 0)
})

test('a Reward whose terms changed is held only at the total they give now', async () => {
  const member = await amal(10)
  assert.deepEqual(await receiveBasket(sent([hire(8)], { reward: 1, terms: TERMS, total: 9000 }), member), { kind: 'prices' })
  // The same total, but it costs other Points than the customer saw.
  assert.deepEqual(await receiveBasket(sent([hire(8)], { reward: 1, terms: '15% off for 5 Points', total: 8500 }), member), { kind: 'prices' })
  assert.deepEqual(await onRecord(), [])
})

test('Points that ran out can’t pay for a Reward', async () => {
  const member = await amal(10)
  await receiveBasket(sent([retouching], { total: 0 }), member)
  await db().update(t.bookings).set({ state: 'done', doneAt: new Date(), jobCounted: true })
  await timePasses('13 months')
  assert.deepEqual(await receiveBasket(sent([hire(8)], { reward: 1, terms: TERMS, total: 8500 }), member), { kind: 'reward' })
})

test('Services alone are saved beside a Booking the owner has Confirmed, and the answer says so, also when sent twice', async () => {
  const first = sent([hire(10), retouching])
  await receiveBasket(first, null)
  await confirmBooking((await listBookings('all'))[0].booking.id)
  const services = sent([retouching], { total: 0, replaces: [first.ref] })
  assert.deepEqual(await receiveBasket(services, null), { kind: 'apart' })
  assert.deepEqual(await receiveBasket(services, null), { kind: 'apart' })
  assert.deepEqual((await onRecord()).map((b) => [b.ref, b.state, b.slots]), [[services.ref, 'requested', []], [first.ref, 'requested', ['confirmed']]])
})

test('Services alone replace a Hold that isn’t Confirmed', async () => {
  const first = sent([hire(10)])
  await receiveBasket(first, null)
  assert.deepEqual(await receiveBasket(sent([retouching], { total: 0, replaces: [first.ref] }), null), { kind: 'saved' })
  assert.deepEqual(await holdStanding(first.ref), { state: 'closed' })
})

test('a Basket with a Space can’t replace a Confirmed Booking', async () => {
  const first = sent([hire(10)])
  await receiveBasket(first, null)
  await confirmBooking((await listBookings('all'))[0].booking.id)
  assert.deepEqual(await receiveBasket(sent([hire(14)], { replaces: [first.ref] }), null), { kind: 'confirmed', ref: first.ref })
})

test('a time that is gone is named by its line', async () => {
  await receiveBasket(sent([hire(10)], { phone: '077 999 9999' }), null)
  assert.deepEqual(await receiveBasket(sent([retouching, hire(14), hire(10)], { total: 20000 }), null), { kind: 'taken', keys: [`spaceHour:color-wall:${DAY}:10`] })
})

test('a page from before this change sends no total: it is held at today’s Price, and without a Reward it can’t have', async () => {
  const member = await amal(5)
  await setHourlyPrice(6000)
  const old = (over: object) => sent([hire(10)], { total: undefined, ...over })
  assert.equal((await receiveBasket(old({ reward: 1 }), member)).kind, 'held')
  assert.deepEqual((await onRecord()).map((b) => [b.total, b.reward]), [[12000, null]])
})

test('a visitor’s Hold needs a name and number; a Member’s are on record', async () => {
  const nameless = { name: '', phone: '12' }
  const answer = await receiveBasket(sent([hire(10)], nameless), null)
  assert.ok(answer.kind === 'details')
  assert.deepEqual(Object.keys(answer.errors), ['name', 'phone'])
  assert.equal((await receiveBasket(sent([hire(10)], nameless), await amal(0))).kind, 'held')
  assert.equal((await listBookings('all'))[0].booking.memberId, 'amal')
})

test('anything that isn’t a Basket is refused', async () => {
  for (const bad of [null, 'x', {}, sent([]), sent([], { total: 0 }), sent([hire(10)], { ref: 'IM-1' }), sent([{ kind: 'x' }]), { ...sent([]), lines: 'x' }]) {
    assert.deepEqual(await receiveBasket(bad, null), { kind: 'invalid' }, JSON.stringify(bad))
  }
})

test('trying again finds the Hold of a Studio package the owner has hidden since; a new one counts as a changed total', async () => {
  await db().insert(t.studioPackages).values({ id: 'half-day', space: 'color-wall', name: 'Half day', hours: 4, price: 10000 })
  const halfDay = (startHour: number) => sent([{ kind: 'studioPackage', id: 'half-day', quantity: 1, time: { day: DAY, startHour, endHour: startHour + 4 } }])
  const basket = halfDay(8)
  const first = await receiveBasket(basket, null)
  assert.equal(first.kind, 'held')
  await db().update(t.studioPackages).set({ visible: false })
  assert.deepEqual(await receiveBasket(basket, null), first)
  assert.deepEqual(await receiveBasket(halfDay(14), null), { kind: 'prices' })
})

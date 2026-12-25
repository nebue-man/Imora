import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { addMember, book, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { ensureWelcomeReward } from '../members/rewards-db.ts'
import { adjustPoints, applyRewardToBooking, pointsOf } from '../points/ledger.ts'
import {
  attachMember, cancelBookingById, changeMemberPhone, createBooking, detachMember, getBooking, keepOpen,
  markBookingDone,
} from './db.ts'

before(useTestDatabase)
beforeEach(clearTables)

const free = async (memberId: string) => (await pointsOf(memberId)).available
const history = async (memberId: string) => (await pointsOf(memberId)).history.map((e) => e.points)
const booking = async (id: number) => (await getBooking(id))!.booking
/** A Member with 12 Points and a Booking that holds 10 of them for 15% off. */
async function withReward() {
  await addMember('amal', '94770000001')
  await adjustPoints('amal', 12, 'start')
  const id = await book('amal')
  assert.equal((await applyRewardToBooking(id, 1)).ok, true)
  return id
}

test('Job done earns the Member 1 Point, and only once', async () => {
  await addMember('amal', '94770000001')
  const id = await book('amal')
  assert.equal((await markBookingDone(id, '', false)).ok, true)
  assert.equal((await markBookingDone(id, '', false)).ok, false)
  assert.equal((await booking(id)).state, 'done')
  assert.deepEqual(await history('amal'), [1])
})

test('Job done spends the Points held for the Reward and earns the usual Point', async () => {
  const id = await withReward()
  assert.equal((await markBookingDone(id, '', true)).ok, true)
  assert.deepEqual((await history('amal')).sort((a, b) => a - b), [-10, 1, 12])
  assert.deepEqual(await pointsOf('amal').then(({ available, held }) => ({ available, held })), { available: 3, held: 0 })
  assert.equal((await booking(id)).total, 85000)
})

test('Job done without a Member, or with 0 Points typed, gives no Points', async () => {
  await addMember('amal', '94770000001')
  assert.equal((await markBookingDone(await book(null), '5', false)).ok, true)
  assert.equal((await markBookingDone(await book('amal'), '0', false)).ok, true)
  assert.deepEqual(await history('amal'), [])
})

test('Cancelling frees the held Points; a Cancelled Booking can’t be Job done', async () => {
  const id = await withReward()
  assert.equal(await free('amal'), 2)
  assert.equal((await cancelBookingById(id)).ok, true)
  assert.equal(await free('amal'), 12)
  assert.equal((await markBookingDone(id, '', true)).ok, false)
  assert.equal((await cancelBookingById(id)).ok, false)
})

test('a Requested Booking closes itself after 60 quiet days, which frees its Points', async () => {
  const id = await withReward()
  await timePasses('59 days 23 hours')
  assert.equal((await booking(id)).state, 'requested')
  await timePasses('1 hour')
  const closed = await booking(id)
  assert.deepEqual([closed.state, closed.closedAutomatically], ['cancelled', true])
  assert.equal(await free('amal'), 12)
})

test('Job done still counts on a Booking past its 60 days that nothing has closed yet', async () => {
  const id = await withReward()
  await timePasses('61 days')
  assert.equal((await markBookingDone(id, '', true)).ok, true)
  assert.deepEqual((await history('amal')).sort((a, b) => a - b), [-10, 1, 12])
})

test('“Keep open” starts the 60 days again, and finished Bookings never close themselves', async () => {
  const kept = await book(null)
  const done = await book(null)
  await markBookingDone(done, '', false)
  await timePasses('50 days')
  assert.equal((await keepOpen(kept)).ok, true)
  assert.equal((await keepOpen(done)).ok, false)
  await timePasses('50 days')
  assert.equal((await booking(kept)).state, 'requested')
  assert.equal((await booking(done)).state, 'done')
})

test('sending the same reference twice keeps the first Booking', async () => {
  const send = (total: number) => createBooking({ source: 'basket', ref: 'IM-AAAAAA', memberId: null, phone: null, items: [], total })
  const first = await send(5000)
  assert.equal(await send(9000), null)
  assert.equal((await booking(first!.id)).total, 5000)
})

test('attaching a finished Booking earns nothing and leaves what was agreed', async () => {
  await addMember('amal', '94770000001')
  const id = await book(null)
  await markBookingDone(id, '', false)
  assert.equal((await attachMember(id, 'amal')).ok, true)
  assert.deepEqual(await history('amal'), [])
  const b = await booking(id)
  assert.deepEqual([b.memberId, b.total, b.phone], ['amal', 100000, '94770000001'])
  assert.equal((await detachMember(id)).ok, false)
})

test('detaching a Member takes the Reward off and frees its Points', async () => {
  const id = await withReward()
  assert.equal((await booking(id)).total, 85000)
  assert.equal((await detachMember(id)).ok, true)
  const b = await booking(id)
  assert.deepEqual([b.memberId, b.reward, b.total], [null, null, 100000])
  assert.equal(await free('amal'), 12)
})

test('the Shop owner can’t take away Points that are held', async () => {
  await withReward()
  assert.equal(await adjustPoints('amal', -3, 'too many'), false)
  assert.equal(await adjustPoints('amal', -2, 'fine'), true)
  assert.equal(await free('amal'), 0)
})

test('Points added by hand don’t bring back ones that ran out', async () => {
  await addMember('amal', '94770000001')
  await markBookingDone(await book('amal'), '5', false)
  await timePasses('13 months')
  assert.equal(await adjustPoints('amal', 3, 'gift'), true)
  assert.equal(await free('amal'), 3)
})

test('a changed phone number must be free, and never earns a Welcome reward', async () => {
  await addMember('amal', '94770000001')
  await addMember('bimal', '94770000002')
  assert.equal((await changeMemberPhone('amal', '94770000002')).ok, false)
  assert.equal((await changeMemberPhone('amal', '94770000003')).ok, true)
  assert.equal((await changeMemberPhone('nobody', '94770000009')).ok, false)
  await changeMemberPhone('amal', '94770000004')
  await ensureWelcomeReward(await addMember('chamal', '94770000003'))
  assert.deepEqual(await history('chamal'), [])
})

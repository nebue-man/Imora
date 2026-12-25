import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq, sql } from 'drizzle-orm'
import { attachMember, cancelBookingById, getBooking, markBookingDone } from '../bookings/db.ts'
import { db } from '../db/client.ts'
import { bookings, members } from '../db/schema.ts'
import { addMember, book, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { ensureWelcomeReward } from '../members/db.ts'
import { rewardLevels } from '../rewards/db.ts'
import { adjustPoints, applyRewardToBooking, pointsOf, releaseRewards, removeReward } from './ledger.ts'

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await addMember('amal', '94770000001')
})

const standing = async () => {
  const { available, held } = await pointsOf('amal')
  return { available, held }
}
const expiredEntries = async () => (await pointsOf('amal')).history.filter((e) => e.note === 'Points expired')
const finishJob = async (points: string) => markBookingDone(await book('amal'), points, false)
const bookWithReward = async () => {
  const id = await book('amal')
  assert.equal((await applyRewardToBooking(id, 1)).ok, true)
  return id
}

test('the starting Reward levels are 10 Points for 15% and 20 Points for 25%', async () => {
  assert.deepEqual((await rewardLevels()).map((l) => [l.id, l.points, l.percent, l.maxOff]), [[1, 10, 15, 25000], [2, 20, 25, 25000]])
})

test('a Reward holds its Points, so they can’t be used on a second Booking', async () => {
  await adjustPoints('amal', 12, 'start')
  const id = await bookWithReward()
  assert.deepEqual(await standing(), { available: 2, held: 10 })
  assert.equal((await getBooking(id))!.booking.total, 85000)
  assert.equal((await applyRewardToBooking(await book('amal'), 1)).ok, false)
  assert.equal((await applyRewardToBooking(id, 1)).ok, false)
})

test('Points held by a Booking past its 60 days are free again, whoever looks first', async () => {
  await adjustPoints('amal', 12, 'start')
  await bookWithReward()
  await timePasses('61 days')
  assert.deepEqual(await standing(), { available: 12, held: 0 })

  await bookWithReward()
  await timePasses('61 days')
  assert.equal(await adjustPoints('amal', -12, 'all of them'), true)

  await adjustPoints('amal', 10, 'again')
  await bookWithReward()
  await timePasses('61 days')
  await bookWithReward()
})

test('taking the Reward off puts the price back and frees the Points', async () => {
  await adjustPoints('amal', 12, 'start')
  const id = await bookWithReward()
  assert.equal((await removeReward(id)).ok, true)
  assert.equal((await removeReward(id)).ok, false)
  const { booking } = (await getBooking(id))!
  assert.deepEqual([booking.reward, booking.total], [null, 100000])
  assert.deepEqual(await standing(), { available: 12, held: 0 })
})

test('Points expire once, 12 months after the last Job done', async () => {
  await finishJob('5')
  assert.ok((await pointsOf('amal')).lastDay)
  await timePasses('11 months')
  assert.deepEqual(await standing(), { available: 5, held: 0 })
  await timePasses('2 months')
  await Promise.all([standing(), standing(), standing()])
  assert.deepEqual(await standing(), { available: 0, held: 0 })
  assert.deepEqual((await expiredEntries()).map((e) => e.points), [-5])
})

test('with no Job done yet, Welcome Points don’t expire', async () => {
  await ensureWelcomeReward({ id: 'amal', email: 'amal@example.com', phone: '94770000001' })
  await timePasses('3 years')
  assert.equal((await pointsOf('amal')).available, 2)
  assert.equal((await pointsOf('amal')).lastDay, null)
})

test('Points added later restart the 12 months for the whole balance', async () => {
  await finishJob('5')
  await timePasses('11 months')
  await adjustPoints('amal', 3, 'gift')
  await timePasses('11 months')
  assert.deepEqual(await standing(), { available: 8, held: 0 })
})

test('held Points don’t expire; once freed, they expire that day', async () => {
  await finishJob('16')
  await timePasses('11 months 15 days')
  const id = await bookWithReward()
  await timePasses('40 days')
  assert.deepEqual(await standing(), { available: 0, held: 10 })
  await cancelBookingById(id)
  assert.deepEqual(await standing(), { available: 0, held: 0 })
  const [latest] = await expiredEntries()
  assert.equal(latest.points, -10)
  assert.ok(Date.now() - latest.createdAt.getTime() < 60_000, 'dated when they were freed')
})

test('a late Job done spends its held Points but doesn’t bring back expired ones', async () => {
  await finishJob('16')
  const id = await bookWithReward()
  await timePasses('13 months')
  assert.equal((await markBookingDone(id, '', true)).ok, true)
  assert.deepEqual(await standing(), { available: 1, held: 0 })
})

test('a new Job done doesn’t save old Points that an overdue Booking still held', async () => {
  await finishJob('10')
  await bookWithReward()
  await timePasses('13 months')
  await finishJob('1')
  assert.deepEqual(await standing(), { available: 1, held: 0 })
})

test('a Reward can still go on a Booking past its 60 days that nothing has closed yet', async () => {
  await adjustPoints('amal', 12, 'start')
  const id = await book('amal')
  await timePasses('61 days')
  const [level] = await rewardLevels()
  assert.equal((await applyRewardToBooking(id, level.id)).ok, true)
  assert.deepEqual(await standing(), { available: 2, held: 10 })
})

test('a Member’s Points still show if closing overdue Bookings fails', async (t) => {
  await adjustPoints('amal', 12, 'start')
  await bookWithReward()
  await timePasses('61 days')
  t.mock.method(console, 'error', () => {})
  await db().execute(sql`create function no_closing() returns trigger language plpgsql as $$ begin raise exception 'down'; end $$`)
  await db().execute(sql`create trigger no_closing before update on bookings for each row execute function no_closing()`)
  try {
    assert.deepEqual(await standing(), { available: 2, held: 10 })
  } finally {
    await db().execute(sql`drop function no_closing cascade`)
  }
})

test('changing a finished Booking later doesn’t move the last day to use Points', async () => {
  await finishJob('5')
  await timePasses('2 months')
  const before = (await pointsOf('amal')).lastDay
  assert.ok(before)
  await db().update(bookings).set({ customerName: 'Amal P.', updatedAt: new Date() })
  assert.equal((await pointsOf('amal')).lastDay, before)
  await timePasses('11 months')
  assert.deepEqual(await standing(), { available: 0, held: 0 })
})

test('a job that gives 0 Points still restarts the 12 months', async () => {
  await finishJob('5')
  await timePasses('11 months')
  await finishJob('0')
  await timePasses('11 months')
  assert.deepEqual(await standing(), { available: 5, held: 0 })
})

test('a job done for a deleted account doesn’t count for the Member it is attached to next', async () => {
  await addMember('bimal', '94770000002')
  const id = await book('bimal')
  await markBookingDone(id, '3', false)
  await db().delete(members).where(eq(members.id, 'bimal'))
  await adjustPoints('amal', 2, 'start')
  await timePasses('14 months')
  assert.equal((await attachMember(id, 'amal')).ok, true)
  const { available, lastDay } = await pointsOf('amal')
  assert.deepEqual([available, lastDay], [2, null])
})

test('attaching work finished earlier neither starts nor restarts the 12 months', async () => {
  await adjustPoints('amal', 2, 'start')
  const old = await book(null)
  await markBookingDone(old, '', false)
  await timePasses('14 months')
  await attachMember(old, 'amal')
  assert.deepEqual(await standing(), { available: 2, held: 0 })

  await finishJob('5')
  await timePasses('7 months')
  const later = await book(null)
  await markBookingDone(later, '', false)
  await timePasses('6 months')
  await attachMember(later, 'amal')
  assert.deepEqual(await standing(), { available: 0, held: 0 })
})

test('deleting an account keeps its Bookings, open ones at their price without the Reward', async () => {
  await adjustPoints('amal', 12, 'start')
  const open = await bookWithReward()
  const done = await book('amal')
  await markBookingDone(done, '', false)
  await releaseRewards('amal')
  await db().delete(members).where(eq(members.id, 'amal'))
  const { booking } = (await getBooking(open))!
  assert.deepEqual([booking.memberId, booking.reward, booking.total], [null, null, 100000])
  assert.equal((await getBooking(done))!.booking.state, 'done')
  assert.deepEqual((await pointsOf('amal')).history, [])
})

test('the Shop owner can’t take away Points that are held', async () => {
  await adjustPoints('amal', 12, 'start')
  await bookWithReward()
  assert.equal(await adjustPoints('amal', -3, 'too many'), false)
  assert.equal(await adjustPoints('amal', -2, 'fine'), true)
  assert.deepEqual(await standing(), { available: 0, held: 10 })
})

test('Points added by hand don’t bring back ones that ran out', async () => {
  await finishJob('5')
  await timePasses('13 months')
  assert.equal(await adjustPoints('amal', 3, 'gift'), true)
  assert.deepEqual(await standing(), { available: 3, held: 0 })
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cancelBooking, closesOn, isStale, markJobDone } from './rules.ts'

const requested = { state: 'requested' as const, memberId: 'm1', reward: null, updatedAt: new Date('2026-12-01T10:00:00Z') }

test('Job done on a Member’s Requested Booking earns 1 Point by default', () => {
  assert.deepEqual(markJobDone(requested, ''), { ok: true, points: 1 })
})

test('Job done on a Booking with no Member earns no Points, even if the owner typed some', () => {
  assert.deepEqual(markJobDone({ ...requested, memberId: null }, '3'), { ok: true, points: 0 })
})

test('the owner can give a different number of Points for one Booking', () => {
  assert.deepEqual(markJobDone(requested, ' 3 '), { ok: true, points: 3 })
  assert.deepEqual(markJobDone(requested, '0'), { ok: true, points: 0 })
})

test('a Points number that isn’t a whole number from 0 to 100 is refused', () => {
  for (const bad of ['-1', '1.5', 'two', '101']) {
    assert.equal(markJobDone(requested, bad).ok, false, bad)
  }
})

test('a Booking that is already Job done or Cancelled can’t be marked Job done again', () => {
  assert.equal(markJobDone({ ...requested, state: 'done' }, '').ok, false)
  assert.equal(markJobDone({ ...requested, state: 'cancelled' }, '').ok, false)
})

test('only a Requested Booking can be Cancelled', () => {
  assert.deepEqual(cancelBooking(requested), { ok: true })
  assert.equal(cancelBooking({ ...requested, state: 'done' }).ok, false)
  assert.equal(cancelBooking({ ...requested, state: 'cancelled' }).ok, false)
})

test('a Requested Booking closes itself after 60 days with no activity, not before', () => {
  const quietSince = new Date('2026-10-01T10:00:00Z')
  const b = { ...requested, updatedAt: quietSince }
  assert.equal(isStale(b, new Date('2026-11-30T09:59:00Z')), false, '59 days and 23 hours')
  assert.equal(isStale(b, new Date('2026-11-30T10:00:00Z')), true, 'exactly 60 days')
})

test('Job done and Cancelled Bookings never close themselves', () => {
  const longAgo = new Date('2025-01-01T00:00:00Z')
  const now = new Date('2026-12-20T00:00:00Z')
  assert.equal(isStale({ ...requested, state: 'done', updatedAt: longAgo }, now), false)
  assert.equal(isStale({ ...requested, state: 'cancelled', updatedAt: longAgo }, now), false)
})

test('the owner is told the day a quiet Requested Booking will close itself', () => {
  assert.equal(closesOn(new Date('2026-10-01T10:00:00Z')).toISOString(), '2026-11-30T10:00:00.000Z')
})

test('a Booking with a Reward needs the owner to confirm who sent the WhatsApp message before Job done', () => {
  const withReward = { ...requested, reward: { points: 10, percent: 15, maxOff: 25000, off: 15000 } }
  assert.equal(markJobDone(withReward, '').ok, false)
  assert.deepEqual(markJobDone(withReward, '', true), { ok: true, points: 1 })
})

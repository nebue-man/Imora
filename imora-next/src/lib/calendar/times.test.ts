import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SlotTime } from './rules.ts'
import { canBook, freeTimes, momentOf, otherTimes, timesFor, type StudioTimes } from './times.ts'

// 10 am on Monday 15 March 2027 in Sri Lanka.
const NOW = new Date('2027-03-15T04:30:00Z')
const DAY = '2027-03-20'
const open: StudioTimes = { opens: 8, closes: 20, closedDays: [], taken: [] }
const time = (startHour: number, endHour: number, day = DAY): SlotTime => ({ space: 'color-wall', day, startHour, endHour })
const taken = (startHour: number, endHour: number, state: 'confirmed' | 'held' | 'blocked' = 'confirmed', day = DAY): StudioTimes => ({
  ...open, taken: [{ ...time(startHour, endHour, day), state }],
})
const starts = (times: SlotTime[]) => times.map((t) => t.startHour)

test('hours are Sri Lankan hours', () => {
  assert.equal(momentOf('2027-03-15', 10).toISOString(), NOW.toISOString())
  assert.equal(momentOf('2027-03-15', 24).toISOString(), momentOf('2027-03-16', 0).toISOString())
})

test('a visitor books at least 24 hours ahead', () => {
  assert.equal(canBook(time(9, 11, '2027-03-16'), open, NOW), false)
  assert.equal(canBook(time(10, 12, '2027-03-16'), open, NOW), true)
  assert.equal(canBook(time(10, 12, '2027-03-14'), open, NOW), false)
})

test('a visitor books at most 90 days ahead', () => {
  assert.equal(canBook(time(8, 10, '2027-06-13'), open, NOW), true)
  assert.equal(canBook(time(8, 10, '2027-06-14'), open, NOW), false)
})

test('the shortest hire is 1 hour and the longest is one opening day', () => {
  assert.equal(canBook(time(8, 9), open, NOW), true)
  assert.equal(canBook(time(8, 8), open, NOW), false)
  assert.equal(canBook(time(8, 20), open, NOW), true)
  assert.equal(canBook(time(7, 10), open, NOW), false)
  assert.equal(canBook(time(19, 21), open, NOW), false)
})

test('a closed day has no times', () => {
  assert.deepEqual(freeTimes('color-wall', DAY, 2, { ...open, closedDays: [{ day: DAY, note: '' }] }, NOW), [])
})

test('the times offered leave 30 minutes around other customers, held or Confirmed', () => {
  for (const state of ['confirmed', 'held'] as const) {
    assert.deepEqual(starts(freeTimes('color-wall', DAY, 2, taken(11, 14, state), NOW)), [8, 15, 16, 17, 18])
  }
})

test('a hire can touch blocked time, and other Spaces don’t matter', () => {
  assert.deepEqual(starts(freeTimes('color-wall', DAY, 2, taken(11, 14, 'blocked'), NOW)), [8, 9, 14, 15, 16, 17, 18])
  assert.equal(freeTimes('audio-studio', DAY, 2, taken(11, 14), NOW).length, 11)
})

test('a package longer than the opening day has no times', () => {
  assert.deepEqual(freeTimes('color-wall', DAY, 13, open, NOW), [])
})

test('when a time has gone, the nearest ones that day are offered', () => {
  assert.deepEqual(starts(otherTimes(time(13, 15), taken(12, 15), NOW, 3)), [9, 16, 17])
})

test('when the whole day has gone, the next day with room is offered', () => {
  const [first] = otherTimes(time(13, 15), taken(8, 20), NOW)
  assert.equal(first.day, '2027-03-21')
  assert.deepEqual(otherTimes(time(8, 21), open, NOW), [])
})

test('a visitor can move within their own Hold, but not onto what is in their Basket', () => {
  const own = { space: 'color-wall', day: DAY, startHour: 10, endHour: 12 } as const
  const times = { opens: 8, closes: 20, closedDays: [], taken: [{ ...own, state: 'held' as const }] }
  const starts = (t: StudioTimes) => freeTimes('color-wall', DAY, 2, t, NOW).map((s) => s.startHour)
  assert.ok(!starts(timesFor(times, [], [])).includes(11))
  assert.ok(starts(timesFor(times, [], [own])).includes(11))
  assert.ok(!starts(timesFor(times, [own], [own])).includes(11))
})

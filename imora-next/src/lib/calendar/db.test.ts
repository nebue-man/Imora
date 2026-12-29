import assert from 'node:assert/strict'
import { before, beforeEach, test } from 'node:test'
import { sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { clearTables, useTestDatabase } from '../db/testing.ts'
import { spaces } from '../spaces/catalog.ts'
import { closeDay, getSlot, removeSlot, reopenDay, saveOpeningHours, saveSlot, slotsBetween, slotsThatDontFit, studioHours } from './db.ts'
import type { SlotDetails } from './rules.ts'

const DAY = '2027-03-20'
const slot = (startHour: number, endHour: number, over: Partial<SlotDetails> = {}): SlotDetails => ({
  space: 'color-wall', day: DAY, startHour, endHour, state: 'confirmed', customerName: 'Nimal', phone: null, note: '', ...over,
})
const blocked = (startHour: number, endHour: number) => slot(startHour, endHour, { state: 'blocked', customerName: '' })
const on = async (day = DAY) => (await slotsBetween(day, day)).map((s) => [s.startHour, s.endHour])
const add = async (s: SlotDetails) => {
  assert.equal(await saveSlot(null, s), null)
  return (await slotsBetween(s.day, s.day)).find((x) => x.space === s.space && x.startHour === s.startHour)!.id
}

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await db().insert(t.spaces).values(spaces)
})

test('the studio starts out open 8 am to 8 pm, and the owner can change that', async () => {
  assert.deepEqual(await studioHours(), { opens: 8, closes: 20, closedDays: [] })
  await saveOpeningHours({ opens: 9, closes: 18 })
  assert.deepEqual(await studioHours(), { opens: 9, closes: 18, closedDays: [] })
})

test('days can be closed and opened again, and closing twice keeps the newer note', async () => {
  await closeDay({ day: '2027-04-14', note: '' })
  await closeDay({ day: '2027-04-13', note: 'New Year' })
  await closeDay({ day: '2027-04-14', note: 'New Year' })
  assert.deepEqual((await studioHours()).closedDays, [{ day: '2027-04-13', note: 'New Year' }, { day: '2027-04-14', note: 'New Year' }])
  await reopenDay('2027-04-13')
  assert.deepEqual((await studioHours()).closedDays, [{ day: '2027-04-14', note: 'New Year' }])
})

test('a Slot is saved, moved and removed', async () => {
  const id = await add(slot(10, 12, { phone: '94771234567', note: 'Paid' }))
  assert.deepEqual(await getSlot(id), { id, ...slot(10, 12, { phone: '94771234567', note: 'Paid' }), bookingId: null, slotNo: null, expiresAt: null })
  assert.equal(await saveSlot(id, slot(11, 14)), null)
  assert.deepEqual(await on(), [[11, 14]])
  await removeSlot(id)
  assert.deepEqual(await on(), [])
  assert.match((await saveSlot(id, slot(11, 14)))?.error ?? '', /removed in the meantime/)
})

test('a taken time is refused, naming what is there and when the next customer can start', async () => {
  await add(slot(10, 12))
  const error = (await saveSlot(null, slot(11, 13)))?.error ?? ''
  assert.match(error, /Nimal, 10 am to 12 noon/)
  assert.match(error, /1 pm/)
  assert.match((await saveSlot(null, slot(12, 14)))?.error ?? '', /Nimal/, 'too soon after a customer')
  assert.equal(await saveSlot(null, slot(13, 15)), null)
  assert.deepEqual(await on(), [[10, 12], [13, 15]])
})

test('the advice for a taken time is only ever a time that can be booked', async () => {
  await add(slot(12, 14))
  assert.match((await saveSlot(null, slot(10, 12)))?.error ?? '', /end by 11 am/)
  const id = await add(slot(18, 20))
  assert.doesNotMatch((await saveSlot(null, slot(18, 20)))?.error ?? '', /must/, 'nothing fits after closing')
  assert.equal(await saveSlot(id, slot(9, 11, { day: '2027-03-21' })), null)
  assert.doesNotMatch((await saveSlot(null, slot(8, 10, { day: '2027-03-21' })))?.error ?? '', /must/, 'no time is left before it')
})

test('Slots left outside the opening hours are listed, but not blocked time or past days', async () => {
  await add(slot(18, 20))
  await add(blocked(16, 18))
  await add(slot(18, 20, { day: '2027-03-01' }))
  const left = await slotsThatDontFit({ opens: 8, closes: 15, closedDays: [] }, '2027-03-15')
  assert.deepEqual(left.map((s) => [s.day, s.startHour]), [[DAY, 18]])
})

test('moving a Slot onto another one is refused and leaves both where they were', async () => {
  await add(slot(10, 12))
  const id = await add(slot(14, 16))
  assert.ok((await saveSlot(id, slot(11, 13)))?.error)
  assert.deepEqual(await on(), [[10, 12], [14, 16]])
})

test('blocked time can touch a customer’s Slot but not overlap it', async () => {
  await add(slot(10, 12))
  assert.equal(await saveSlot(null, blocked(12, 13)), null)
  assert.equal(await saveSlot(null, blocked(8, 10)), null)
  assert.match((await saveSlot(null, blocked(11, 12)))?.error ?? '', /Nimal/)
  assert.match((await saveSlot(null, blocked(9, 11)))?.error ?? '', /Blocked, 8 am to 10 am/)
})

test('the four Spaces are independent, and so are the days', async () => {
  await add(slot(10, 12))
  assert.equal(await saveSlot(null, slot(10, 12, { space: 'audio-studio' })), null)
  assert.equal(await saveSlot(null, slot(10, 12, { day: '2027-03-21' })), null)
  assert.equal((await slotsBetween(DAY, '2027-03-21')).length, 3)
})

test('the database itself refuses a clash, whatever the code does', async () => {
  const values = { space: 'color-wall' as const, day: DAY, state: 'confirmed' as const }
  await db().insert(t.slots).values({ ...values, startHour: 10, endHour: 12 })
  await assert.rejects(db().insert(t.slots).values({ ...values, startHour: 12, endHour: 14 }))
  await assert.rejects(db().insert(t.slots).values({ ...values, state: 'blocked', startHour: 11, endHour: 12 }))
  await assert.rejects(db().execute(sql`insert into slots (space, day, state, start_hour, end_hour) values ('color-wall', ${DAY}, 'blocked', 16, 16)`))
})

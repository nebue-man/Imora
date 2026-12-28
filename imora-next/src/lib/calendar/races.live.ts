// Two people taking the same time at the same moment, on a real Neon database: the
// in-process one used by `npm test` handles one request at a time, so it can't prove this.
// Run with `npm run test:live`. Preview database only; everything it adds is removed.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { slots } from '../db/schema.ts'
import { onlyOnPreview } from '../db/testing.ts'
import { saveSlot, slotsBetween } from './db.ts'
import type { SlotDetails } from './rules.ts'

onlyOnPreview()

const DAY = '2999-01-01'
const slot = (startHour: number, endHour: number): SlotDetails => ({
  space: 'color-wall', day: DAY, startHour, endHour, state: 'confirmed', customerName: 'live-test', phone: null, note: '',
})
const clear = async () => { await db().delete(slots).where(eq(slots.day, DAY)) }

before(clear)
after(clear)

test('the same time taken several times at once: one gets it, the others are told', async () => {
  for (let round = 0; round < 3; round++) {
    await clear()
    const results = await Promise.all(Array.from({ length: 5 }, () => saveSlot(null, slot(10, 12))))
    assert.equal(results.filter((r) => r === null).length, 1)
    assert.ok(results.every((r) => r === null || /taken/i.test(r.error)), JSON.stringify(results))
    assert.equal((await slotsBetween(DAY, DAY)).length, 1)
  }
})

test('two customers with no gap between them, at once: only one gets in', async () => {
  for (let round = 0; round < 3; round++) {
    await clear()
    const results = await Promise.all([saveSlot(null, slot(10, 12)), saveSlot(null, slot(12, 14))])
    assert.equal(results.filter((r) => r === null).length, 1)
  }
})

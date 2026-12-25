import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { markBookingDone } from '../bookings/db.ts'
import { db } from '../db/client.ts'
import { members } from '../db/schema.ts'
import { addMember, book, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { pointsStanding } from '../rewards/db.ts'
import { ensureWelcomeReward, pointsHistory } from './rewards-db.ts'

before(useTestDatabase)
beforeEach(clearTables)

const history = async (memberId: string) => (await pointsHistory(memberId)).map((e) => e.points)

test('the Welcome reward comes once, however often it is checked', async () => {
  const amal = await addMember('amal', '94770000001')
  await Promise.all([ensureWelcomeReward(amal), ensureWelcomeReward(amal)])
  await ensureWelcomeReward(amal)
  assert.deepEqual(await history('amal'), [2])
})

test('an email or phone that had it can’t earn it again, even after the account is deleted', async () => {
  const amal = await addMember('amal', '94770000001')
  await ensureWelcomeReward(amal)
  await db().delete(members).where(eq(members.id, 'amal'))

  await ensureWelcomeReward(await addMember('samephone', '94770000001'))
  assert.deepEqual(await history('samephone'), [])
  await ensureWelcomeReward({ ...(await addMember('sameemail', '94770000002')), email: 'AMAL@example.com' })
  assert.deepEqual(await history('sameemail'), [])
})

test('a Welcome reward that arrives late doesn’t bring back Points that ran out', async () => {
  const amal = await addMember('amal', '94770000001')
  await markBookingDone(await book('amal'), '5', false)
  await timePasses('13 months')
  await ensureWelcomeReward(amal)
  assert.equal((await pointsStanding('amal')).available, 2)
})

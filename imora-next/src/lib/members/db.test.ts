import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { markBookingDone } from '../bookings/db.ts'
import { db } from '../db/client.ts'
import { members } from '../db/schema.ts'
import { addMember, book, clearTables, timePasses, useTestDatabase } from '../db/testing.ts'
import { pointsOf } from '../points/ledger.ts'
import { changeMemberPhone, ensureWelcomeReward, findMembers } from './db.ts'

before(useTestDatabase)
beforeEach(clearTables)

const history = async (memberId: string) => (await pointsOf(memberId)).history.map((e) => e.points)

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
  assert.equal((await pointsOf('amal')).available, 2)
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

test('Members are found by phone however it is written, by email and by name', async () => {
  await addMember('amal', '94771234567')
  await addMember('bimal_p', '94770000002')
  const find = async (q: string) => (await findMembers(q)).map((m) => m.id)
  for (const q of ['077 123 4567', '+94771234567', '1234', 'AMAL@example', 'amal']) assert.ok((await find(q)).includes('amal'), q)
  assert.deepEqual(await find('077 123 4567'), ['amal'])
  assert.deepEqual(await find('_'), ['bimal_p'], 'a typed _ is only a _')
  assert.equal((await find('')).length, 2)
})

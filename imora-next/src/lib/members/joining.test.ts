import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { addMember, clearTables, useTestDatabase } from '../db/testing.ts'
import { emailOfJoinLink, finishJoin, startJoin } from './joining.ts'

const EMAIL = 'nimal@example.com'
const PHONE = '94771234567'
const details = { name: 'Nimal', phone: PHONE, offers: false }

const passwords = async () => (await db().select({ p: t.memberAccounts.password }).from(t.memberAccounts)).map((r) => r.p)
const link = async (email = EMAIL) => (await startJoin(email))!

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await db().delete(t.memberVerifications)
})

test('asking to join stores no Member, only a hash of the link', async () => {
  const token = await link()
  assert.equal((await db().select().from(t.members)).length, 0)
  const [row] = await db().select().from(t.memberVerifications)
  assert.ok(!row.identifier.includes(token))
  assert.equal(await emailOfJoinLink(token), EMAIL)
})

test('the link makes a confirmed Member with the password chosen after opening it', async () => {
  const r = await finishJoin(await link(), details, 'hash')
  assert.equal(r.ok, true)
  const [m] = await db().select().from(t.members)
  assert.deepEqual([m.email, m.phone, m.name, m.emailVerified], [EMAIL, PHONE, 'Nimal', true])
  assert.deepEqual(await passwords(), ['hash'])
})

test('a link works once, and ends the other links for that email', async () => {
  const [a, b, other] = [await link(), await link(), await link('kamala@example.com')]
  await finishJoin(a, details, 'hash')
  assert.deepEqual(await finishJoin(a, details, 'other'), { ok: false, reason: 'link' })
  assert.deepEqual(await finishJoin(b, details, 'other'), { ok: false, reason: 'link' })
  assert.deepEqual(await passwords(), ['hash'])
  assert.equal(await emailOfJoinLink(other), 'kamala@example.com')
})

test('two answers at once from two links make one Member', async () => {
  const [a, b] = [await link(), await link()]
  const all = await Promise.all([finishJoin(a, details, 'A'), finishJoin(b, details, 'B')])
  assert.equal(all.filter((r) => r.ok).length, 1)
  assert.equal((await passwords()).length, 1)
})

test('an account somebody else prepared for this email is gone, with its password', async () => {
  await db().insert(t.members).values({ id: 'planted', name: 'Nimal', email: EMAIL, phone: '94770000001', emailVerified: false })
  await db().insert(t.memberAccounts).values({ id: 'planted', accountId: 'planted', providerId: 'credential', userId: 'planted', password: 'attacker' })
  const r = await finishJoin(await link(), details, 'owner')
  assert.equal(r.ok, true)
  assert.deepEqual(await passwords(), ['owner'])
  assert.equal((await db().select().from(t.members).where(eq(t.members.id, 'planted'))).length, 0)
})

test('a wrong, empty or expired link makes nothing', async () => {
  const token = await link()
  await db().update(t.memberVerifications).set({ expiresAt: new Date(Date.now() - 1000) })
  for (const x of [token, '', 'nonsense', '%']) assert.deepEqual(await finishJoin(x, details, 'hash'), { ok: false, reason: 'link' })
  assert.equal((await db().select().from(t.members)).length, 0)
})

test('a reset-password token is not a join link', async () => {
  await db().insert(t.memberVerifications).values({ id: 'r', identifier: 'reset-password:abc', value: 'some-id', expiresAt: new Date(Date.now() + 60000) })
  assert.equal(await emailOfJoinLink('abc'), null)
})

test('a taken phone number says so and keeps the link', async () => {
  await addMember('amal', PHONE)
  const token = await link()
  assert.deepEqual(await finishJoin(token, details, 'hash'), { ok: false, reason: 'phone' })
  assert.equal((await finishJoin(token, { ...details, phone: '94770000002' }, 'hash')).ok, true)
})

test('an email with an account gets no join link, and an older link can’t touch it', async () => {
  const token = await link('amal@example.com')
  await addMember('amal', '94770000003')
  assert.equal(await startJoin('amal@example.com'), null)
  assert.deepEqual(await finishJoin(token, details, 'hash'), { ok: false, reason: 'email' })
})

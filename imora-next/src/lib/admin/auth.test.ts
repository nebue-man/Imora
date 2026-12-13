import { test } from 'node:test'
import assert from 'node:assert/strict'
import { afterFailedLogin, afterSuccessfulLogin, canTryLogin, hashPassword, sessionExpiry, verifyPassword, type LoginState } from './auth.ts'

test('a hashed password verifies with the right password and fails with a wrong one', async () => {
  const stored = await hashPassword('correct horse battery staple')
  assert.notEqual(stored, 'correct horse battery staple')
  assert.equal(await verifyPassword('correct horse battery staple', stored), true)
  assert.equal(await verifyPassword('Correct horse battery staple', stored), false)
  assert.equal(await verifyPassword('', stored), false)
})

test('hashing the same password twice gives different stored values (random salt)', async () => {
  assert.notEqual(await hashPassword('same'), await hashPassword('same'))
})

test('verifyPassword rejects a malformed stored value instead of throwing', async () => {
  assert.equal(await verifyPassword('anything', 'not-a-real-hash'), false)
})

const at = (iso: string) => new Date(iso)
const fresh: LoginState = { failedAttempts: 0, lockedUntil: null }

test('five wrong passwords lock the account for 15 minutes; the sixth try is refused even if correct', () => {
  let s = fresh
  const now = at('2027-01-10T10:00:00Z')
  for (let i = 0; i < 4; i++) {
    assert.equal(canTryLogin(s, now).allowed, true)
    s = afterFailedLogin(s, now)
  }
  assert.equal(s.lockedUntil, null)
  s = afterFailedLogin(s, now) // 5th failure
  assert.deepEqual(s.lockedUntil, at('2027-01-10T10:15:00Z'))

  const during = canTryLogin(s, at('2027-01-10T10:14:59Z'))
  assert.equal(during.allowed, false)
  assert.deepEqual(during.retryAt, at('2027-01-10T10:15:00Z'))
})

test('after the lock ends, login is allowed again with a fresh count of 5 tries', () => {
  let s: LoginState = { failedAttempts: 0, lockedUntil: at('2027-01-10T10:15:00Z') }
  const later = at('2027-01-10T10:15:00Z')
  assert.equal(canTryLogin(s, later).allowed, true)
  s = afterFailedLogin(s, later)
  assert.equal(s.failedAttempts, 1)
  assert.equal(s.lockedUntil, null)
})

test('a successful login clears failed attempts; sessions last 7 days', () => {
  assert.deepEqual(afterSuccessfulLogin(), fresh)
  assert.deepEqual(sessionExpiry(at('2027-01-10T10:00:00Z')), at('2027-01-17T10:00:00Z'))
})

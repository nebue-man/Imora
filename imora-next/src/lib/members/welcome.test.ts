import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WELCOME_POINTS, welcomeFingerprints, welcomeReward } from './welcome.ts'

const SECRET = 'test-secret-at-least-32-characters-long'
const ana = { email: 'Ana@Example.com', phone: '94771234567' }
const nobodyUsed = () => false

test('a new email and phone get the Welcome reward, and both fingerprints are kept', () => {
  const r = welcomeReward(ana, nobodyUsed, SECRET)
  assert.equal(r.points, WELCOME_POINTS)
  assert.equal(r.fingerprints.length, 2)
})

test('the same email in another case or with spaces counts as already used', () => {
  const used = new Set(welcomeFingerprints({ email: ' ana@example.COM ', phone: '94770000000' }, SECRET))
  const r = welcomeReward(ana, (fp) => used.has(fp), SECRET)
  assert.equal(r.points, 0)
})

test('a phone number that already earned a Welcome reward blocks a new email', () => {
  const used = new Set(welcomeFingerprints({ email: 'someone@else.com', phone: ana.phone }, SECRET))
  const r = welcomeReward({ email: 'brand@new.com', phone: ana.phone }, (fp) => used.has(fp), SECRET)
  assert.equal(r.points, 0)
  assert.equal(r.fingerprints.length, 2, 'the new email is remembered too, so it cannot earn one later')
})

test('fingerprints never contain the email or phone and change with the secret', () => {
  const fps = welcomeFingerprints(ana, SECRET)
  for (const fp of fps) {
    assert.ok(!fp.toLowerCase().includes('ana@example.com') && !fp.includes(ana.phone))
  }
  assert.notDeepEqual(welcomeFingerprints(ana, 'another-secret-at-least-32-characters'), fps)
})

test('an email and a phone with the same text get different fingerprints', () => {
  const [emailFp, phoneFp] = welcomeFingerprints({ email: '94771234567', phone: '94771234567' }, SECRET)
  assert.notEqual(emailFp, phoneFp)
})

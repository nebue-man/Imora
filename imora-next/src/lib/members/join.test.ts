import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseJoin } from './join.ts'

const filled = { name: '  Ana Perera ', email: ' Ana@Example.com ', phone: '077 123 4567', password: 'correct horse' }

test('a filled-in form gives a clean Member, with the phone in one form and offers off by default', () => {
  assert.deepEqual(parseJoin(filled), {
    ok: true,
    value: { name: 'Ana Perera', email: 'ana@example.com', phone: '94771234567', password: 'correct horse', offers: false },
  })
})

test('the offers box counts only when ticked', () => {
  const r = parseJoin({ ...filled, offers: 'on' })
  assert.equal(r.ok && r.value.offers, true)
})

test('each wrong field gets its own message', () => {
  const r = parseJoin({ name: ' ', email: 'not-an-email', phone: '123', password: 'short' })
  assert.equal(r.ok, false)
  if (!r.ok) assert.deepEqual(Object.keys(r.errors).sort(), ['email', 'name', 'password', 'phone'])
})

test('a password is kept exactly as typed, spaces included, and must be 8 to 128 characters', () => {
  assert.equal(parseJoin({ ...filled, password: ' 7 chars' }).ok, true)
  assert.equal(parseJoin({ ...filled, password: '7 chars' }).ok, false)
  assert.equal(parseJoin({ ...filled, password: 'x'.repeat(129) }).ok, false)
  const r = parseJoin({ ...filled, password: '  spaced  ' })
  assert.equal(r.ok && r.value.password, '  spaced  ')
})

test('missing fields are errors, not crashes', () => {
  const r = parseJoin({})
  assert.equal(r.ok, false)
})

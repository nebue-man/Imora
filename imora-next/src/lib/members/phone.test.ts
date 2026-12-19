import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizePhone } from './phone.ts'

test('a Sri Lankan mobile number written any common way becomes one form', () => {
  for (const written of ['0771234567', '077 123 4567', '+94 77 123 4567', '94771234567', '+94-77-123-4567', '(077) 123-4567', '0094771234567']) {
    assert.equal(normalizePhone(written), '94771234567', `"${written}"`)
  }
})

test('a Sri Lankan landline is accepted too', () => {
  assert.equal(normalizePhone('011 234 5678'), '94112345678')
})

test('a foreign number with a + and its country code is kept as it is', () => {
  assert.equal(normalizePhone('+44 7911 123456'), '447911123456')
})

test('anything that is not a phone number is rejected', () => {
  for (const bad of ['', 'abc', '12345', '077123456', '07712345678', '+94 77 123 456', '0771234567x']) {
    assert.equal(normalizePhone(bad), null, `"${bad}" should be rejected`)
  }
})

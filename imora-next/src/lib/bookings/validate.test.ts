import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAdjustment, parseHandBooking } from './validate.ts'

test('the owner can add or remove Points by hand with a note', () => {
  assert.deepEqual(parseAdjustment({ points: '+3', note: ' Thank-you for the referral ' }, 5), {
    ok: true, value: { points: 3, note: 'Thank-you for the referral' },
  })
  assert.deepEqual(parseAdjustment({ points: '-5', note: 'Duplicate entry' }, 5), { ok: true, value: { points: -5, note: 'Duplicate entry' } })
})

test('a hand change needs a note, because the Member sees it in their history', () => {
  const r = parseAdjustment({ points: '2', note: '  ' }, 0)
  assert.equal(r.ok, false)
  assert.ok(!r.ok && r.errors.note)
})

test('the Points change must be a whole number other than 0, up to 1,000 either way', () => {
  for (const points of ['', '0', '1.5', 'abc', '1001', '-1001']) {
    const r = parseAdjustment({ points, note: 'x' }, 5000)
    assert.ok(!r.ok && r.errors.points, points)
  }
})

test('removing more Points than the Member has is refused', () => {
  const r = parseAdjustment({ points: '-6', note: 'Correction' }, 5)
  assert.ok(!r.ok && r.errors.points)
})

test('a hand-added Booking saves the work as one item with its price, plus the WhatsApp number and name', () => {
  assert.deepEqual(parseHandBooking({ work: ' Studio Hire, 4 hours ', total: '24,000', phone: '077 123 4567', name: ' Ana ' }), {
    ok: true,
    value: {
      items: [{ name: 'Studio Hire, 4 hours', quantity: 1, original: 24000, final: 24000, discount: null }],
      total: 24000,
      phone: '94771234567',
      customerName: 'Ana',
    },
  })
})

test('the WhatsApp number and name can be left empty', () => {
  const r = parseHandBooking({ work: 'Podcast edit', total: '0', phone: '', name: '' })
  assert.ok(r.ok && r.value.phone === null && r.value.customerName === '')
})

test('a hand-added Booking needs the work, a price in whole rupees, and a real phone number if one is given', () => {
  const r = parseHandBooking({ work: ' ', total: '12.50', phone: '123' })
  assert.ok(!r.ok)
  assert.deepEqual(Object.keys(r.errors).sort(), ['phone', 'total', 'work'])
})

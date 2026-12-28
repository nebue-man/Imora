import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseContact, parseHandBooking } from './validate.ts'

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

test('a Hold needs a name and a WhatsApp number', () => {
  assert.deepEqual(parseContact({ name: ' Nimal ', phone: '077 123 4567' }), { ok: true, value: { name: 'Nimal', phone: '94771234567' } })
  const bad = parseContact({ name: ' ', phone: 'soon' })
  assert.ok(!bad.ok)
  assert.deepEqual(Object.keys(bad.errors), ['name', 'phone'])
  assert.equal(parseContact({ name: 'x'.repeat(81), phone: '0771234567' }).ok, false)
})

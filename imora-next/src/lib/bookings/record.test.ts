import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookingFromBasket, isBookingRef, newBookingRef, totalText } from './record.ts'
import type { Catalog, SubService } from '../services/types.ts'

test('a new Booking reference looks like IM-7K3Q9P and passes the check', () => {
  const ref = newBookingRef()
  assert.match(ref, /^IM-[A-Z0-9]{6}$/)
  assert.equal(isBookingRef(ref), true)
  assert.notEqual(newBookingRef(), ref)
})

test('references avoid look-alike characters (0, O, 1, I, L) so they’re easy to read out', () => {
  const many = Array.from({ length: 200 }, newBookingRef).join('')
  assert.doesNotMatch(many.replaceAll('IM-', ''), /[0O1IL]/)
})

test('the check refuses anything that isn’t a reference', () => {
  for (const bad of ['', 'IM-7K3Q9', 'IM-7K3Q9PX', 'im-7k3q9p', 'XX-7K3Q9P', 'IM-7K3Q0P', 'IM-7K3Q9P; drop']) {
    assert.equal(isBookingRef(bad), false, bad)
  }
})

const sub = (id: string, price: number, over: Partial<SubService> = {}): SubService => ({
  id, service: 'photography', name: id, description: '', inclusions: [], price, repeatable: true, visible: true, ...over,
})
const catalog: Catalog = {
  services: [{ slug: 'photography', name: 'Wedding', summary: '', description: '', coverImage: '' }],
  subServices: [sub('extra-hour', 15000, { name: 'Extra hour of coverage' }), sub('old-thing', 9000, { visible: false })],
  packages: [
    { id: 'signature', service: 'photography', name: 'Signature', description: '', items: [], inclusions: [], price: 420000, visible: true },
  ],
  spaces: [],
  studioPackages: [],
  discounts: [
    { id: 'eb', name: 'Early-bird', kind: 'percent', value: 10, target: { type: 'packages', ids: ['signature'] }, visible: true },
  ],
}

test('a Booking saves Services without a price, whatever the browser sends', () => {
  const sent = [
    { kind: 'package', id: 'signature', quantity: 1, price: 1 },
    { kind: 'subService', id: 'extra-hour', quantity: 2, lineFinal: 1 },
  ]
  assert.deepEqual(bookingFromBasket(sent, catalog, '2027-03-15'), {
    ok: true,
    items: [
      { name: 'Signature Wedding package', quantity: 1, original: null, final: null, discount: null },
      { name: 'Extra hour of coverage', quantity: 2, original: null, final: null, discount: null },
    ],
    total: 0,
    slots: [],
    keys: [],
  })
})

test('items no longer offered are left out, and a Basket with nothing left is refused', () => {
  const r = bookingFromBasket([{ kind: 'subService', id: 'old-thing', quantity: 1 }, { kind: 'package', id: 'gone', quantity: 1 }], catalog, '2027-03-15')
  assert.equal(r.ok, false)
})

test('anything that isn’t a list of Basket lines is refused', () => {
  for (const bad of [null, 'x', {}, [{ kind: 'nope', id: 'a', quantity: 1 }], [{ kind: 'package', id: 5, quantity: 1 }]]) {
    assert.equal(bookingFromBasket(bad, catalog, '2027-03-15').ok, false, JSON.stringify(bad))
  }
  const tooMany = Array.from({ length: 51 }, () => ({ kind: 'subService', id: 'extra-hour', quantity: 1 }))
  assert.equal(bookingFromBasket(tooMany, catalog, '2027-03-15').ok, false)
})

test('a Basket can hold 100 or more of one item, up to 999', () => {
  for (const quantity of [100, 999]) {
    assert.equal(bookingFromBasket([{ kind: 'subService', id: 'extra-hour', quantity }], catalog, '2027-03-15').ok, true, String(quantity))
  }
})

test('a quantity that isn’t a sensible whole number is refused', () => {
  for (const quantity of [Number.NaN, Infinity, 1.5, 0, 1000]) {
    assert.equal(bookingFromBasket([{ kind: 'subService', id: 'extra-hour', quantity }], catalog, '2027-03-15').ok, false, String(quantity))
  }
})

test('a hired Space becomes a Slot to keep, numbered so it can be told apart from the others', () => {
  const studio: Catalog = {
    ...catalog,
    spaces: [{ slug: 'color-wall', name: 'Color Wall', summary: '', description: '', photos: ['/a.jpg'], coverFocus: 'center', inclusions: [], hourlyPrice: 6000 }],
  }
  const time = (day: string) => ({ day, startHour: 10, endHour: 12 })
  const r = bookingFromBasket([
    { kind: 'spaceHour', id: 'color-wall', quantity: 1, time: time('2027-03-20') },
    { kind: 'subService', id: 'extra-hour', quantity: 1 },
    { kind: 'spaceHour', id: 'color-wall', quantity: 1, time: time('2027-03-21') },
  ], studio, '2027-03-15')
  assert.ok(r.ok)
  assert.deepEqual(r.items.map((i) => [i.slotNo, i.original, i.final]), [[1, 12000, 12000], [undefined, null, null], [2, 12000, 12000]])
  assert.equal(r.total, 24000)
  assert.deepEqual(r.slots, [
    { space: 'color-wall', ...time('2027-03-20'), slotNo: 1 },
    { space: 'color-wall', ...time('2027-03-21'), slotNo: 2 },
  ])
  assert.deepEqual(r.keys, ['spaceHour:color-wall:2027-03-20:10', 'spaceHour:color-wall:2027-03-21:10'])
})

test('a total in words never calls unpriced work free', () => {
  const item = (final: number | null) => ({ name: 'x', quantity: 1, original: final, final, discount: null })
  assert.equal(totalText({ items: [item(12000)], total: 12000 }), 'LKR 12,000')
  assert.equal(totalText({ items: [item(12000), item(null)], total: 12000 }), 'LKR 12,000 for studio time')
  assert.equal(totalText({ items: [item(null)], total: 0 }), null)
})

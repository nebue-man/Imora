import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asLine, basketReducer, bookingMessage, lineKey, pricedPart, resolveBasket, typedQuantity, type BasketState } from './basket.ts'
import type { Catalog, SubService } from './types.ts'

const empty: BasketState = { lines: [] }

test('adding a repeatable Sub-service twice stacks its quantity; a one-off item or Package stays at 1', () => {
  let s = basketReducer(empty, { type: 'add', kind: 'subService', id: 'extra-hour', repeatable: true })
  s = basketReducer(s, { type: 'add', kind: 'subService', id: 'extra-hour', repeatable: true })
  s = basketReducer(s, { type: 'add', kind: 'subService', id: 'full-day', repeatable: false })
  s = basketReducer(s, { type: 'add', kind: 'subService', id: 'full-day', repeatable: false })
  s = basketReducer(s, { type: 'add', kind: 'package', id: 'signature', repeatable: false })
  s = basketReducer(s, { type: 'add', kind: 'package', id: 'signature', repeatable: false })

  assert.deepEqual(s.lines, [
    { kind: 'subService', id: 'extra-hour', quantity: 2 },
    { kind: 'subService', id: 'full-day', quantity: 1 },
    { kind: 'package', id: 'signature', quantity: 1 },
  ])
})

test('quantity can be changed but never drops below 1; remove and clear take lines out', () => {
  let s: BasketState = {
    lines: [
      { kind: 'subService', id: 'extra-hour', quantity: 2 },
      { kind: 'package', id: 'signature', quantity: 1 },
    ],
  }
  s = basketReducer(s, { type: 'setQuantity', key: 'subService:extra-hour', quantity: 5 })
  assert.equal(s.lines[0].quantity, 5)
  s = basketReducer(s, { type: 'setQuantity', key: 'subService:extra-hour', quantity: 0 })
  assert.equal(s.lines[0].quantity, 1)

  s = basketReducer(s, { type: 'remove', key: 'package:signature' })
  assert.deepEqual(s.lines, [{ kind: 'subService', id: 'extra-hour', quantity: 1 }])

  s = basketReducer(s, { type: 'clear' })
  assert.deepEqual(s.lines, [])
})

test('quantity stops at 999, however it got there', () => {
  const item = { kind: 'subService', id: 'extra-hour' } as const
  let s = basketReducer({ lines: [{ ...item, quantity: 998 }] }, { type: 'add', ...item, repeatable: true })
  s = basketReducer(s, { type: 'add', ...item, repeatable: true })
  assert.equal(s.lines[0].quantity, 999)
  s = basketReducer(s, { type: 'setQuantity', key: 'subService:extra-hour', quantity: 1000 })
  assert.equal(s.lines[0].quantity, 999)
  // e.g. saved in the browser by an older version of the site
  s = basketReducer(s, { type: 'replace', lines: [{ ...item, quantity: 1500 }] })
  assert.equal(s.lines[0].quantity, 999)
})

const sub = (id: string, price: number, over: Partial<SubService> = {}): SubService => ({
  id, service: 'photography', name: id, description: '', inclusions: [], price, repeatable: true, visible: true, ...over,
})
const catalog: Catalog = {
  services: [
    { slug: 'photography', name: 'Wedding', summary: '', description: '', coverImage: '' },
  ],
  subServices: [
    sub('extra-hour', 15000, { name: 'Extra hour of coverage' }),
    sub('full-day', 185000, { name: 'Full-day wedding coverage', repeatable: false }),
    sub('old-thing', 9000, { visible: false }),
  ],
  packages: [
    { id: 'signature', service: 'photography', name: 'Signature', description: '', items: [], inclusions: [], price: 420000, visible: true },
  ],
  spaces: [],
  studioPackages: [],
  discounts: [
    { id: 'eb', name: 'Early-bird', kind: 'percent', value: 10, target: { type: 'packages', ids: ['signature'] }, endsOn: '2027-03-31', visible: true },
  ],
}

test('Services have no Price or Discount in the Basket, and add nothing to the total', () => {
  const r = resolveBasket([{ kind: 'package', id: 'signature', quantity: 1 }, { kind: 'subService', id: 'extra-hour', quantity: 2 }], catalog, '2027-03-15')
  assert.deepEqual(r.items.map((i) => [i.name, i.quantity, i.lineOriginal, i.lineFinal, i.discount]), [
    ['Signature Wedding package', 1, null, null, null],
    ['Extra hour of coverage', 2, null, null, null],
  ])
  assert.deepEqual([r.total, r.dropped, pricedPart(r)], [0, 0, 'none'])
})

test('resolveBasket drops hidden or deleted items, counts them, and keeps one-off items at quantity 1', () => {
  const r = resolveBasket(
    [
      { kind: 'subService', id: 'old-thing', quantity: 1 },
      { kind: 'package', id: 'gone', quantity: 1 },
      { kind: 'subService', id: 'full-day', quantity: 3 },
    ],
    catalog,
    '2027-03-15',
  )
  assert.equal(r.dropped, 2)
  assert.deepEqual(r.lines, [{ kind: 'subService', id: 'full-day', quantity: 1 }])
})

test('bookingMessage lists Services with their quantity, no prices and no total, then a date prompt', () => {
  const r = resolveBasket([{ kind: 'package', id: 'signature', quantity: 1 }, { kind: 'subService', id: 'extra-hour', quantity: 2 }], catalog, '2027-03-15')
  assert.equal(bookingMessage(r), ["Hi Imora, I'd like to book:", '• Signature Wedding package', '• Extra hour of coverage ×2', 'Preferred date: ___'].join('\n'))
})

test('bookingMessage ends with the Booking reference when there is one', () => {
  const r = resolveBasket([{ kind: 'subService', id: 'extra-hour', quantity: 1 }], catalog, '2027-03-15')
  assert.deepEqual(bookingMessage(r, 'IM-7K3Q9P').split('\n').slice(-2), ['Preferred date: ___', 'Booking ref: IM-7K3Q9P'])
})

test('a typed quantity takes whole numbers up to 999; an empty box or 0 is no quantity', () => {
  const read = (text: string) => typedQuantity(text)
  assert.deepEqual(read('100'), { text: '100', quantity: 100, capped: false })
  assert.deepEqual(read('007'), { text: '7', quantity: 7, capped: false })
  assert.deepEqual(read('999'), { text: '999', quantity: 999, capped: false })
  assert.deepEqual(read('1500'), { text: '999', quantity: 999, capped: true })
  assert.deepEqual(read('9'.repeat(400)), { text: '999', quantity: 999, capped: true })
  assert.deepEqual(read('0'), { text: '0', quantity: null, capped: false })
  for (const none of ['', 'abc']) assert.deepEqual(read(none), { text: '', quantity: null, capped: false }, none)
})

test('a pasted decimal isn’t read as ten times more; thousands separators are fine', () => {
  assert.equal(typedQuantity('1.5').quantity, 1)
  assert.equal(typedQuantity('-20.0').quantity, 20)
  assert.deepEqual(typedQuantity('1,500'), { text: '999', quantity: 999, capped: true })
})

const studio: Catalog = {
  ...catalog,
  spaces: [{ slug: 'color-wall', name: 'Color Wall', summary: '', description: '', photos: ['/a.jpg'], coverFocus: 'center', inclusions: [], hourlyPrice: 6000 }],
  studioPackages: [{ id: 'half', space: 'color-wall', name: 'Half day', hours: 4, inclusions: [], price: 28000, visible: true }],
  discounts: [{ id: 'wall', name: 'Wall week', kind: 'amount', value: 1000, target: { type: 'space', space: 'color-wall' }, visible: true }],
}
const time = (startHour: number, endHour: number, day = '2027-03-20') => ({ day, startHour, endHour })
const wall = (t: ReturnType<typeof time>) => ({ kind: 'spaceHour' as const, id: 'color-wall', quantity: 1, time: t })

test('each time in a Space is its own line, which can be moved or removed', () => {
  let s = basketReducer(empty, { type: 'add', kind: 'spaceHour', id: 'color-wall', repeatable: false, time: time(10, 12) })
  s = basketReducer(s, { type: 'add', kind: 'spaceHour', id: 'color-wall', repeatable: false, time: time(10, 12) })
  s = basketReducer(s, { type: 'add', kind: 'spaceHour', id: 'color-wall', repeatable: false, time: time(10, 12, '2027-03-21') })
  assert.deepEqual(s.lines, [wall(time(10, 12)), wall(time(10, 12, '2027-03-21'))])
  s = basketReducer(s, { type: 'setTime', key: lineKey(s.lines[0]), time: time(14, 16) })
  assert.deepEqual(s.lines[0], wall(time(14, 16)))
  s = basketReducer(s, { type: 'remove', key: lineKey(s.lines[1]) })
  assert.equal(s.lines.length, 1)
})

test('a Space costs its Hourly price for each hour, less any Discount; a Studio package costs its own Price', () => {
  const b = resolveBasket([wall(time(10, 13)), { kind: 'studioPackage', id: 'half', quantity: 1, time: time(14, 18) }], studio, '2027-03-15')
  assert.deepEqual(b.items.map((i) => [i.name, i.lineOriginal, i.lineFinal]), [
    ['Color Wall, 3 hours', 18000, 15000],
    ['Color Wall, Half day package', 28000, 27000],
  ])
  assert.deepEqual(b.items[0].slot, { space: 'color-wall', ...time(10, 13) })
  assert.deepEqual(b.lines, [wall(time(10, 13)), { kind: 'studioPackage', id: 'half', quantity: 1, time: time(14, 18) }])
})

test('a hire is dropped when its day has passed, or its Studio package is now a different length', () => {
  const b = resolveBasket([wall(time(10, 12, '2027-03-14')), { kind: 'studioPackage', id: 'half', quantity: 1, time: time(10, 12) }], studio, '2027-03-15')
  assert.deepEqual([b.items.length, b.dropped], [0, 2])
})

test('the message gives a Space’s day and time, and asks for a date only when something else needs one', () => {
  const only = bookingMessage(resolveBasket([wall(time(10, 12))], studio, '2027-03-15'), 'IM-AAAAAA')
  assert.equal(only, [
    'Hi Imora, I\'d like to book:',
    '• Color Wall, 2 hours, 20 Mar 2027, 10 am to 12 noon — LKR 12,000 (Wall week −LKR 1,000: LKR 10,000)',
    'Total: LKR 10,000',
    'Booking ref: IM-AAAAAA',
  ].join('\n'))
  const both = bookingMessage(resolveBasket([wall(time(10, 12)), { kind: 'subService', id: 'extra-hour', quantity: 1 }], studio, '2027-03-15'))
  assert.match(both, /Preferred date: ___$/)
})

test('a stored or sent line is only accepted if it makes sense', () => {
  assert.deepEqual(asLine({ ...wall(time(10, 12)), quantity: 5, price: 1 }), wall(time(10, 12)))
  const bad = [null, 'x', { kind: 'nope', id: 'a', quantity: 1 }, { kind: 'spaceHour', id: 'color-wall', quantity: 1 }, wall(time(12, 10)), wall(time(10, 12.5)), wall(time(10, 25)), wall(time(10, 12, '2027-02-30'))]
  for (const line of bad) assert.equal(asLine(line), null, JSON.stringify(line))
})

test('bookingMessage shows a picked Reward and the total after it', () => {
  const r = resolveBasket([wall(time(10, 12))], { ...studio, discounts: [] }, '2027-03-15')
  assert.deepEqual(bookingMessage(r, 'IM-7K3Q9P', { points: 10, percent: 15, maxOff: 25000, off: 1800 }).split('\n').slice(2), [
    'Reward (15% off for 10 Points): −LKR 1,800',
    'Total: LKR 10,200',
    'Booking ref: IM-7K3Q9P',
  ])
})

test('with a Space and a Service together, only the Space has a price and the total says so', () => {
  const r = resolveBasket([wall(time(10, 12)), { kind: 'subService', id: 'extra-hour', quantity: 2 }], { ...studio, discounts: [] }, '2027-03-15')
  assert.deepEqual([r.total, pricedPart(r)], [12000, 'some'])
  assert.deepEqual(bookingMessage(r).split('\n').slice(1), [
    '• Color Wall, 2 hours, 20 Mar 2027, 10 am to 12 noon — LKR 12,000',
    '• Extra hour of coverage ×2',
    'Studio total: LKR 12,000',
    'Preferred date: ___',
  ])
})

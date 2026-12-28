import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MemberPoints } from '../rewards/rules.ts'
import { resolveBasket } from '../services/basket.ts'
import type { Catalog } from '../services/types.ts'
import { markSent, prepareSend, saveBooking, trackSave, unsavedRefs, type BookingSend } from './send.ts'

const catalog = (price: number): Catalog => ({
  services: [],
  subServices: [
    { id: 'retouch', service: 'post-production', name: 'Photo retouching', description: '', inclusions: [], price, repeatable: true, visible: true },
  ],
  packages: [],
  spaces: [],
  studioPackages: [],
  discounts: [],
})
const basket = (quantity: number, price = 2500) =>
  resolveBasket(quantity ? [{ kind: 'subService', id: 'retouch', quantity }] : [], catalog(price), '2027-03-15')
const member = (available: number): MemberPoints => ({
  signedIn: true, available, held: 0, levels: [{ id: 7, points: 10, percent: 15, maxOff: 25000 }],
})
const sent = (s: BookingSend | null) => markSent(s!)

test('an empty Basket has nothing to send', () => {
  assert.equal(prepareSend(null, basket(0), null, null), null)
})

test('the message, the total and the reference belong together', () => {
  const s = prepareSend(null, basket(100), null, null)!
  assert.equal(s.total, 250000)
  assert.match(s.message, /Photo retouching ×100 — LKR 250,000/)
  assert.ok(s.message.endsWith(`Booking ref: ${s.ref}`))
})

test('sending the same Basket again keeps its reference', () => {
  const first = sent(prepareSend(null, basket(2), null, null))
  assert.equal(prepareSend(first, basket(2), null, null)!.ref, first.ref)
})

test('a changed Basket gets a new reference, also when it is changed back', () => {
  const first = sent(prepareSend(null, basket(2), null, null))
  const changed = prepareSend(first, basket(3), null, null)!
  assert.notEqual(changed.ref, first.ref)
  assert.notEqual(prepareSend(changed, basket(2), null, null)!.ref, first.ref)
})

test('a changed Price gets a new reference, so /admin saves the total in the new message', () => {
  const first = sent(prepareSend(null, basket(2, 2500), null, null))
  const next = prepareSend(first, basket(2, 3000), null, null)!
  assert.notEqual(next.ref, first.ref)
  assert.equal(next.total, 6000)
})

test('a picked Reward comes off the total; one the Member can’t afford doesn’t', () => {
  const s = prepareSend(null, basket(4), member(10), 7)!
  assert.equal(s.levelId, 7)
  assert.equal(s.total, 8500)
  assert.match(s.message, /Reward \(15% off for 10 Points\): −LKR 1,500/)

  const poor = prepareSend(null, basket(4), member(9), 7)!
  assert.equal(poor.levelId, null)
  assert.equal(poor.total, 10000)
})

test('a sent Booking keeps its Reward while its Points are held', () => {
  const first = sent(prepareSend(null, basket(4), member(10), 7))
  const after = prepareSend(first, basket(4), member(0), 7)!
  assert.equal(after.ref, first.ref)
  assert.equal(after.levelId, 7)
})

test('changing a sent Basket drops the Reward when no Points are free, and sending doesn’t bring it back', () => {
  const first = sent(prepareSend(null, basket(4), member(10), 7))
  const changed = prepareSend(first, basket(5), member(0), 7)!
  assert.equal(changed.levelId, null)
  assert.equal(prepareSend(sent(changed), basket(5), member(0), 7)!.levelId, null)
})

test('a sent Booking stays as it was sent when the owner changes the Reward, or the Member signs out', () => {
  const first = sent(prepareSend(null, basket(4), member(10), 7))
  const edited: MemberPoints = { signedIn: true, available: 0, held: 10, levels: [{ id: 7, points: 10, percent: 20, maxOff: 25000 }] }
  assert.equal(prepareSend(first, basket(4), edited, 7), first)
  assert.equal(prepareSend(first, basket(4), { signedIn: false }, 7), first)
})

test('before sending, a Reward the owner has changed shows its new terms', () => {
  const first = prepareSend(null, basket(4), member(10), 7)!
  const edited: MemberPoints = { signedIn: true, available: 10, held: 0, levels: [{ id: 7, points: 10, percent: 20, maxOff: 25000 }] }
  assert.equal(prepareSend(first, basket(4), edited, 7)!.total, 8000)
})

test('Points that come free later don’t change a sent Booking; picking the Reward then makes a new one', () => {
  const first = sent(prepareSend(null, basket(4), member(9), null))
  assert.equal(prepareSend(first, basket(4), member(10), null), first)
  const picked = prepareSend(first, basket(4), member(10), 7)!
  assert.equal(picked.levelId, 7)
  assert.notEqual(picked.ref, first.ref)
})

test('a Booking counts as unsaved until one try succeeds, whatever order the answers come in', () => {
  let saves = trackSave({}, 'IM-AAAAAA', false)
  saves = trackSave(saves, 'IM-BBBBBB', true)
  assert.deepEqual(unsavedRefs(saves), ['IM-AAAAAA'])
  assert.deepEqual(unsavedRefs(trackSave(saves, 'IM-AAAAAA', true)), [])
  // Saved already; sending it again while offline doesn't undo that.
  assert.deepEqual(unsavedRefs(trackSave(saves, 'IM-BBBBBB', false)), ['IM-AAAAAA'])
})

test('saving posts the reference, lines and Reward, and reports whether it worked', async () => {
  const s = prepareSend(null, basket(4), member(10), 7)!
  let body: unknown
  const reply = (status: number) => async (_url: string, init: RequestInit) => {
    body = JSON.parse(String(init.body))
    return new Response(null, { status })
  }
  assert.equal(await saveBooking(s, reply(204)), true)
  assert.deepEqual(body, { ref: s.ref, lines: [{ kind: 'subService', id: 'retouch', quantity: 4 }], reward: 7 })
  for (const status of [400, 429, 500]) assert.equal(await saveBooking(s, reply(status)), false, String(status))
  assert.equal(await saveBooking(s, async () => { throw new TypeError('offline') }), false)
})

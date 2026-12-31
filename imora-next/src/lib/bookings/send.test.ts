import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MemberPoints } from '../rewards/rules.ts'
import { resolveBasket } from '../services/basket.ts'
import type { Catalog } from '../services/types.ts'
import { markSent, parseKept, parseTried, pointsWithout, prepareAfterHold, prepareSend, saveBooking, takeHold, trackSave, unsavedRefs, type BookingSend, type KeptHold } from './send.ts'

const catalog = (hourlyPrice: number): Catalog => ({
  services: [],
  subServices: [
    { id: 'retouch', service: 'post-production', name: 'Photo retouching', description: '', inclusions: [], price: 2500, repeatable: true, visible: true },
  ],
  packages: [],
  spaces: [{ slug: 'color-wall', name: 'Color Wall', summary: '', description: '', photos: ['/a.jpg'], coverFocus: 'center', inclusions: [], hourlyPrice }],
  studioPackages: [],
  discounts: [],
})
const hire = (hours: number) => ({ kind: 'spaceHour' as const, id: 'color-wall', quantity: 1, time: { day: '2027-03-20', startHour: 8, endHour: 8 + hours } })
/** A Space for so many hours. */
const basket = (hours: number, price = 2500) => resolveBasket(hours ? [hire(hours)] : [], catalog(price), '2027-03-15')
const services = resolveBasket([{ kind: 'subService', id: 'retouch', quantity: 4 }], catalog(2500), '2027-03-15')
const member = (available: number): MemberPoints => ({
  signedIn: true, available, held: 0, levels: [{ id: 7, points: 10, percent: 15, maxOff: 25000 }],
})
const sent = (s: BookingSend | null) => markSent(s!)

test('an empty Basket has nothing to send', () => {
  assert.equal(prepareSend(null, basket(0), null, null), null)
})

test('the message, the total and the reference belong together', () => {
  const s = prepareSend(null, basket(10), null, null)!
  assert.equal(s.total, 25000)
  assert.match(s.message, /Color Wall, 10 hours, .* — LKR 25,000/)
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

test('a Reward can’t go on Services alone, because they have no price to take it off', () => {
  const s = prepareSend(null, services, member(10), 7)!
  assert.deepEqual([s.levelId, s.reward, s.total], [null, null, 0])
  assert.doesNotMatch(s.message, /LKR|Total|Reward/)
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
  assert.equal(await saveBooking(s, [], reply(204)), true)
  assert.deepEqual(body, { ref: s.ref, lines: [hire(4)], reward: 7 })
  for (const status of [400, 429, 500]) assert.equal(await saveBooking(s, [], reply(status)), false, String(status))
  assert.equal(await saveBooking(s, [], async () => { throw new TypeError('offline') }), false)
})

test('a Hold posts who it is for and what it replaces, and passes the answer on', async () => {
  const s = prepareSend(null, basket(1), null, null)!
  const contact = { name: 'Nimal', phone: '077 123 4567' }
  let body: unknown
  const held = { kind: 'held', until: '2027-03-16T04:30:00.000Z' } as const
  const answer = await takeHold(s, contact, ['IM-AAAAAA'], async (_url, init) => {
    body = JSON.parse(String(init.body))
    return Response.json(held)
  })
  assert.deepEqual(answer, held)
  assert.deepEqual(body, { ref: s.ref, lines: s.lines, ...contact, replaces: ['IM-AAAAAA'] })
})

test('a Hold with no usable answer counts as failed', async () => {
  const s = prepareSend(null, basket(1), null, null)!
  const contact = { name: 'Nimal', phone: '077 123 4567' }
  assert.deepEqual(await takeHold(s, contact, [], async () => new Response(null, { status: 500 })), { kind: 'failed' })
  assert.deepEqual(await takeHold(s, contact, [], async () => new Response(null, { status: 429 })), { kind: 'tooOften' })
  assert.deepEqual(await takeHold(s, contact, [], async () => { throw new TypeError('offline') }), { kind: 'failed' })
})

const held = (send: BookingSend, state: 'held' | 'confirmed' | 'ranOut' | 'closed' = 'held'): KeptHold => ({
  send, standing: state === 'held' ? { state, until: '2027-03-16T04:30:00.000Z', times: [] } : state === 'confirmed' ? { state, times: [] } : { state },
})

test('a held Basket survives a reload, and changing it back brings the Hold back', () => {
  const kept = parseKept(JSON.stringify(held(sent(prepareSend(null, basket(2), null, null)))))!
  assert.equal(prepareAfterHold(kept, null, basket(2), null, null)!.ref, kept.send.ref)
  const changed = prepareAfterHold(kept, kept.send, basket(3), null, null)!
  assert.notEqual(changed.ref, kept.send.ref)
  assert.equal(prepareAfterHold(kept, changed, basket(2), null, null), kept.send)
  for (const bad of [null, '', '{', '{}', '{"send":{"ref":"x"}}']) assert.equal(parseKept(bad), null)
})

test('once a Hold ran out or was Cancelled, the same Basket is a new Booking', () => {
  const send = sent(prepareSend(null, basket(2), null, null))
  for (const state of ['ranOut', 'closed'] as const) {
    const again = prepareAfterHold(held(send, state), send, basket(2), null, null)!
    assert.notEqual(again.ref, send.ref)
    assert.equal(prepareAfterHold(held(send, state), again, basket(2), null, null), again)
  }
})

test('a changed Basket keeps its Reward, because the held Booking gives its Points back', () => {
  const send = sent(prepareSend(null, basket(4), member(10), 7))
  for (const state of ['held', 'ranOut'] as const) assert.equal(prepareAfterHold(held(send, state), send, basket(5), member(0), 7)!.levelId, 7)
  // A Cancelled one has given them back already, so they aren't counted twice.
  assert.equal(prepareAfterHold(held(send, 'closed'), send, basket(5), member(0), 7)!.levelId, null)
  assert.deepEqual(pointsWithout(held(send), member(3)), { ...member(13), held: 0 })
})

test('tries whose answer never came survive a reload; anything damaged is left out', () => {
  const s = prepareSend(null, basket(1), null, null)!
  assert.deepEqual(parseTried(JSON.stringify([s, null, { ref: 'x' }])), [s])
  for (const bad of [null, '', '{', '{}']) assert.deepEqual(parseTried(bad), [])
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cellAt, clashes, fits, hourLabel, openingText, parseMove, parseOpeningHours, parseSlot, weekOf, type Slot, type SlotTime, type StudioHours } from './rules.ts'

const TODAY = '2027-03-15' // a Monday
const studio: StudioHours = { opens: 8, closes: 20, closedDays: [{ day: '2027-04-14', note: 'New Year' }] }
const at = (startHour: number, endHour: number, state: Slot['state'] = 'confirmed', over: Partial<Slot> = {}): Slot => ({
  id: startHour, space: 'color-wall', day: TODAY, startHour, endHour, state, customerName: 'Nimal', phone: null, note: '', bookingId: null, slotNo: null, expiresAt: null, ...over,
})
const form = { space: 'color-wall', day: '2027-03-20', startHour: '10', endHour: '13', state: 'confirmed', customerName: ' Nimal ', phone: '077 123 4567', note: ' Paid ' }
const errorsOf = (over: Record<string, string>, current?: SlotTime) => {
  const r = parseSlot({ ...form, ...over }, studio, TODAY, current)
  return r.ok ? {} : r.errors
}

test('hours read the way people say them', () => {
  assert.deepEqual([0, 8, 12, 13, 24].map(hourLabel), ['midnight', '8 am', '12 noon', '1 pm', 'midnight'])
})

test('a phone booking is a Confirmed Slot with who it is for', () => {
  assert.deepEqual(parseSlot(form, studio, TODAY), {
    ok: true,
    value: { space: 'color-wall', day: '2027-03-20', startHour: 10, endHour: 13, state: 'confirmed', customerName: 'Nimal', phone: '94771234567', note: 'Paid' },
  })
  assert.ok(errorsOf({ customerName: '' }).customerName)
  assert.ok(errorsOf({ phone: 'abc' }).phone)
  assert.deepEqual(errorsOf({ phone: '' }), {})
})

test('blocked time needs no name, and can be a single hour', () => {
  const r = parseSlot({ ...form, state: 'blocked', customerName: '', phone: '', endHour: '11', note: 'Painting' }, studio, TODAY)
  assert.ok(r.ok)
  assert.deepEqual([r.value.customerName, r.value.phone, r.value.note], ['', null, 'Painting'])
})

test('a customer’s hire is at least 2 hours, inside the opening hours, on a day the studio is open', () => {
  assert.match(errorsOf({ endHour: '11' }).endHour, /2 hours/)
  assert.ok(errorsOf({ endHour: '10' }).endHour)
  assert.ok(errorsOf({ startHour: '7' }).startHour)
  assert.ok(errorsOf({ endHour: '21' }).endHour)
  assert.ok(errorsOf({ startHour: '10.5' }).startHour)
  assert.deepEqual(errorsOf({ startHour: '8', endHour: '20' }), {}, 'the longest is one opening day')
  assert.match(errorsOf({ day: '2027-04-14' }).day, /closed/)
  assert.ok(errorsOf({ day: '2027-02-30' }).day)
  assert.ok(errorsOf({ space: 'ballroom' }).space)
  assert.ok(errorsOf({ state: 'held' }).state)
})

test('the owner can add a Slot today, but not in the past', () => {
  assert.deepEqual(errorsOf({ day: TODAY }), {})
  assert.match(errorsOf({ day: '2027-03-14' }).day, /past/)
})

test('a note can still be changed on a Slot whose time would no longer be allowed', () => {
  const old: SlotTime = { space: 'color-wall', day: '2027-03-01', startHour: 6, endHour: 9 }
  const same = { day: old.day, startHour: '6', endHour: '9' }
  assert.deepEqual(errorsOf(same, old), {})
  assert.ok(errorsOf({ ...same, endHour: '10' }, old).startHour, 'moving it checks the time again')
})

test('customers need a gap, so the next start is the following hour; blocked time needs none', () => {
  assert.equal(clashes(at(10, 12), at(12, 14)), true)
  assert.equal(clashes(at(12, 14), at(10, 12)), true)
  assert.equal(clashes(at(10, 12), at(13, 15)), false)
  assert.equal(clashes(at(10, 12), at(12, 14, 'blocked')), false)
  assert.equal(clashes(at(10, 12), at(11, 14, 'blocked')), true)
  assert.equal(clashes(at(10, 12), at(10, 12, 'confirmed', { space: 'audio-studio' })), false)
  assert.equal(clashes(at(10, 12), at(10, 12, 'confirmed', { day: '2027-03-16' })), false)
})

test('the day view shows each hour as a Slot, the rest of one, the gap after a customer, or free', () => {
  const slots = [at(10, 12), at(14, 16, 'blocked')]
  assert.deepEqual([9, 10, 11, 12, 13, 14, 15, 16].map((h) => cellAt(slots, h).kind), ['free', 'slot', 'rest', 'gap', 'free', 'slot', 'rest', 'free'])
  assert.equal(cellAt([at(10, 12), at(12, 13, 'blocked')], 12).kind, 'slot', 'blocked time can fill the gap')
})

test('a week runs from Monday to Sunday', () => {
  assert.deepEqual([weekOf(TODAY)[0], weekOf('2027-03-21')[0], weekOf('2027-03-21')[6]], ['2027-03-15', '2027-03-15', '2027-03-21'])
  assert.equal(weekOf('2027-01-01')[0], '2026-12-28')
})

test('opening hours are whole hours with room for the shortest hire', () => {
  assert.deepEqual(parseOpeningHours({ opens: '9', closes: '24' }), { ok: true, value: { opens: 9, closes: 24 } })
  for (const [opens, closes] of [['9', '10'], ['20', '8'], ['9', '25'], ['0', '24'], ['', '20'], ['-1', '20']]) {
    assert.equal(parseOpeningHours({ opens, closes }).ok, false, `${opens} to ${closes}`)
  }
})

test('the Space pages say when the studio is open, and name the closed days people can book around', () => {
  assert.equal(openingText({ ...studio, closedDays: [] }, TODAY), 'Open every day, 8 am to 8 pm.')
  assert.equal(openingText(studio, TODAY), 'Open every day, 8 am to 8 pm, except 14 Apr 2027.')
  const more = [...studio.closedDays, { day: '2027-03-14', note: '' }, { day: '2027-12-25', note: '' }, { day: '2027-04-13', note: '' }]
  assert.equal(openingText({ ...studio, closedDays: more }, TODAY), 'Open every day, 8 am to 8 pm, except 13 Apr 2027 and 14 Apr 2027.')
  const longer = ['2027-04-12', '2027-04-13', '2027-04-14', '2027-05-01'].map((day) => ({ day, note: '' }))
  assert.equal(openingText({ ...studio, closedDays: longer }, TODAY), 'Open every day, 8 am to 8 pm, except 12 Apr 2027 to 14 Apr 2027 and 1 May 2027.')
})

test('a Slot stops fitting when the hours change or the day is closed', () => {
  assert.equal(fits(at(8, 20), studio), true)
  assert.equal(fits(at(8, 20), { ...studio, opens: 9 }), false)
  assert.equal(fits(at(18, 20), { ...studio, closes: 19 }), false)
  assert.equal(fits(at(10, 12, 'confirmed', { day: '2027-04-14' }), studio), false)
})

test('moving a Booking’s Slot keeps its length, and says so at the start when it would end too late', () => {
  const booked = at(10, 13)
  const move = (input: object) => parseMove({ day: '2027-03-20', note: '', ...input }, booked, studio, TODAY)
  assert.deepEqual(move({ startHour: '14', note: ' Later ' }), { ok: true, value: { day: '2027-03-20', startHour: 14, note: 'Later' } })
  const late = move({ startHour: '18' })
  assert.ok(!late.ok)
  assert.deepEqual(Object.keys(late.errors), ['startHour'])
  assert.equal(move({ startHour: '' }).ok, false)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkReward, rewardFor, rewardProgress } from './rules.ts'

const ten = { id: 1, points: 10, percent: 15, maxOff: 25000 }
const twenty = { id: 2, points: 20, percent: 25, maxOff: 25000 }

test('a Reward takes its percentage off the total, in whole rupees', () => {
  assert.equal(rewardFor(ten, 100000).off, 15000)
  assert.equal(rewardFor(ten, 9999).off, 1500)
})

test('a Reward never takes off more than its maximum', () => {
  assert.equal(rewardFor(ten, 408000).off, 25000)
})

test('the picked Reward keeps its terms, so later changes by the owner don’t alter the Booking', () => {
  assert.deepEqual(rewardFor(ten, 100000), { points: 10, percent: 15, maxOff: 25000, off: 15000 })
})

const booking = { state: 'requested' as const, memberId: 'm1', phone: '94771234567', total: 100000, reward: null }
const member = { phone: '94771234567', available: 12 }

test('a Reward can be used on a Member’s Requested Booking when they have the Points', () => {
  assert.deepEqual(checkReward(booking, member, ten), { ok: true, reward: { points: 10, percent: 15, maxOff: 25000, off: 15000 } })
})

test('exactly enough Points is enough; one short is not', () => {
  assert.equal(checkReward(booking, { ...member, available: 10 }, ten).ok, true)
  assert.equal(checkReward(booking, { ...member, available: 9 }, ten).ok, false)
})

test('a Reward needs the Booking’s WhatsApp number to be the Member’s, when the number is known', () => {
  assert.equal(checkReward({ ...booking, phone: '94770000000' }, member, ten).ok, false)
  assert.equal(checkReward({ ...booking, phone: null }, member, ten).ok, true)
})

test('no Reward on a finished or Cancelled Booking, one without a Member, one that has a Reward, or a free one', () => {
  assert.equal(checkReward({ ...booking, state: 'done' }, member, ten).ok, false)
  assert.equal(checkReward({ ...booking, state: 'cancelled' }, member, ten).ok, false)
  assert.equal(checkReward({ ...booking, memberId: null }, null, ten).ok, false)
  assert.equal(checkReward({ ...booking, reward: rewardFor(ten, 100000) }, member, ten).ok, false)
  assert.equal(checkReward({ ...booking, total: 0 }, member, ten).ok, false)
})

test('progress lists the Rewards a Member can use now and how far the next one is', () => {
  assert.deepEqual(rewardProgress([twenty, ten], 12), { usable: [ten], next: { level: twenty, missing: 8 } })
  assert.deepEqual(rewardProgress([ten, twenty], 2), { usable: [], next: { level: ten, missing: 8 } })
  assert.deepEqual(rewardProgress([ten, twenty], 20), { usable: [ten, twenty], next: null })
})

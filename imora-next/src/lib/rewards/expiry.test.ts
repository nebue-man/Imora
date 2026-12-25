import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expiredAt, lastDayToUse } from './expiry.ts'

const at = (s: string) => new Date(s)

test('Points can be used until 12 months after the last Job done', () => {
  assert.equal(lastDayToUse({ lastJobDone: at('2026-12-25T06:00:00Z'), lastAdded: at('2026-12-25T06:00:00Z') }), '2027-12-25')
})

test('the day is the Sri Lankan one: a job finished just after midnight there counts as that day', () => {
  assert.equal(lastDayToUse({ lastJobDone: at('2026-12-25T19:00:00Z'), lastAdded: null }), '2027-12-26')
})

test('a job done on 29 February lasts until 28 February', () => {
  assert.equal(lastDayToUse({ lastJobDone: at('2028-02-29T06:00:00Z'), lastAdded: null }), '2029-02-28')
})

test('with no Job done yet, Points such as the Welcome reward don’t expire', () => {
  assert.equal(lastDayToUse({ lastJobDone: null, lastAdded: at('2020-01-01T00:00:00Z') }), null)
})

test('Points the owner adds after the last job restart the 12 months', () => {
  assert.equal(lastDayToUse({ lastJobDone: at('2025-01-10T06:00:00Z'), lastAdded: at('2026-12-01T06:00:00Z') }), '2027-12-01')
})

test('Points last through the whole of the last day in Sri Lanka, and expire at midnight there', () => {
  assert.equal(expiredAt('2027-12-25', at('2027-12-25T18:29:59Z')), null)
  assert.equal(expiredAt('2027-12-25', at('2027-12-25T18:30:00Z'))?.toISOString(), '2027-12-25T18:30:00.000Z')
  assert.equal(expiredAt('2027-12-25', at('2028-03-01T00:00:00Z'))?.toISOString(), '2027-12-25T18:30:00.000Z')
  assert.equal(expiredAt(null, at('2030-01-01T00:00:00Z')), null)
})

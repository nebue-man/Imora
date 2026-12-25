import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAdjustment } from './adjustment.ts'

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

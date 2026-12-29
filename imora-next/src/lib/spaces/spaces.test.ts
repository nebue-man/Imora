import assert from 'node:assert/strict'
import { before, beforeEach, test } from 'node:test'
import { closeDay, saveOpeningHours } from '../calendar/db.ts'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { clearTables, useTestDatabase } from '../db/testing.ts'
import type { Discount } from '../services/types.ts'
import { spaces, studioPackages } from './catalog.ts'
import { getSpacePage, getSpaces, spaceEnquiry } from './index.ts'

const TODAY = '2027-03-15'
const addDiscount = (over: Partial<Discount> & Pick<Discount, 'target'>) =>
  db().insert(t.discounts).values({ id: 'd', name: 'Quiet week', kind: 'percent', value: 10, visible: true, ...over })
const page = async (slug: Parameters<typeof getSpacePage>[0]) => (await getSpacePage(slug, TODAY))!

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  // Out of order on purpose: `sort` decides.
  await db().insert(t.spaces).values(spaces.map((s, sort) => ({ ...s, sort })).reverse())
  await db().insert(t.studioPackages).values(studioPackages)
})

test('the studio has its four Spaces, in the agreed order', async () => {
  assert.deepEqual((await getSpaces(TODAY)).map((s) => s.name), ['Infinity Wall Studio', 'Audio Recording Studio', 'IMORA Resonance', 'IMORA Chromatic'])
})

test('a Space page has its own visible Studio packages and no one else’s', async () => {
  await db().insert(t.studioPackages).values({ id: 'x', space: 'color-wall', name: 'Not ready', hours: 3, price: 1, visible: false })
  const p = await page('color-wall')
  assert.equal(p.space.name, 'IMORA Chromatic')
  assert.deepEqual(p.packages.map((x) => x.name), ['Creator', 'Pro', 'Full Day'])
})

test('packages that add something come after the plain ones', async () => {
  assert.deepEqual((await page('podcast-space')).packages.map((x) => x.name), ['Creator', 'Pro', 'Basic with cameras', 'Creator with cameras', 'Pro with cameras'])
})

test('a Space that isn’t in the database has no page', async () => {
  await clearTables()
  assert.equal(await getSpacePage('color-wall', TODAY), null)
})

test('a Discount shows on the Space it is for, with the reduced prices, and only while it runs', async () => {
  await addDiscount({ target: { type: 'space', space: 'infinity-room' }, endsOn: TODAY })
  const wall = await page('infinity-room')
  assert.equal(wall.space.hourly.final, 5400)
  assert.deepEqual(wall.packages.map((x) => x.pricing.final), [13500, 22500])
  assert.deepEqual(wall.discounts.map((d) => d.name), ['Quiet week'])
  assert.deepEqual((await page('color-wall')).discounts, [])
  assert.deepEqual((await getSpaces(TODAY)).map((s) => s.hourly.final), [5400, 4000, 5000, 3000])
  assert.equal((await getSpacePage('infinity-room', '2027-03-16'))!.space.hourly.final, 6000)
})

test('a Space page says when the studio is open, as set in the Admin', async () => {
  await saveOpeningHours({ opens: 9, closes: 18 })
  await closeDay({ day: '2027-04-14', note: '' })
  assert.equal((await page('color-wall')).opening, 'Open every day, 9 am to 6 pm, except 14 Apr 2027.')
})

test('asking about a Space by the hour names it and its Hourly price', async () => {
  const { space } = await page('infinity-room')
  assert.equal(
    spaceEnquiry(space),
    "Hi Imora, I'd like to hire the Infinity Wall Studio.\nPrice: LKR 6,000 per hour\nHours: ___\nPreferred date and start time: ___",
  )
})

test('asking while a Discount runs names both prices', async () => {
  await addDiscount({ target: { type: 'everything' } })
  const { space } = await page('podcast-space')
  assert.match(spaceEnquiry(space), /hire IMORA Resonance\.$/m)
  assert.match(spaceEnquiry(space), /^Price: LKR 5,000 per hour \(Quiet week −10%: LKR 4,500\)$/m)
})

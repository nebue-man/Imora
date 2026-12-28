import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatLKR, packageSavings, priceFor } from './pricing.ts'
import type { SpaceSlug } from '../spaces/types.ts'
import type { Discount, Package, Priceable, SubService } from './types.ts'

test('formatLKR shows the LKR label with thousands separators', () => {
  assert.equal(formatLKR(250000), 'LKR 250,000')
  assert.equal(formatLKR(1500), 'LKR 1,500')
  assert.equal(formatLKR(0), 'LKR 0')
})

const sub = (id: string, service: SubService['service'], price: number): SubService => ({
  id, service, name: id, description: '', inclusions: [], price, repeatable: true, visible: true,
})
const pkg = (price: number, items: Package['items'], service: Package['service'] = 'photography'): Package => ({
  id: 'p', service, name: 'p', description: '', items, inclusions: [], price, visible: true,
})

const subServices = [
  sub('full-day', 'photography', 180000),
  sub('extra-hour', 'photography', 15000),
  sub('wedding-film', 'video', 120000),
]

test('packageSavings is the items bought separately minus the package price, counting quantities and items from other Services', () => {
  // 180,000 + 2 × 15,000 + 120,000 = 330,000 separately
  const signature = pkg(300000, [
    { subServiceId: 'full-day', quantity: 1 },
    { subServiceId: 'extra-hour', quantity: 2 },
    { subServiceId: 'wedding-film', quantity: 1 },
  ])
  assert.equal(packageSavings(signature, subServices), 30000)
})

test('packageSavings is 0 when the package is not cheaper than its items', () => {
  const pricey = pkg(200000, [{ subServiceId: 'full-day', quantity: 1 }])
  assert.equal(packageSavings(pricey, subServices), 0)
})

const discount = (over: Partial<Discount> & Pick<Discount, 'kind' | 'value' | 'target'>): Discount => ({
  id: over.id ?? `${over.kind}-${over.value}`, name: over.name ?? 'Offer', visible: true, ...over,
})
const asSub = (s: SubService): Priceable => ({ kind: 'subService', ...s })
const asPkg = (p: Package): Priceable => ({ kind: 'package', ...p })
const TODAY = '2027-03-15'

test('priceFor applies a Service-wide percentage Discount to that Service only', () => {
  const earlyBird = discount({ kind: 'percent', value: 10, target: { type: 'service', service: 'photography' } })
  const fullDay = asSub(sub('full-day', 'photography', 180000))
  const film = asSub(sub('wedding-film', 'video', 120000))

  const a = priceFor(fullDay, [earlyBird], TODAY)
  assert.equal(a.original, 180000)
  assert.equal(a.final, 162000)
  assert.equal(a.discount?.id, earlyBird.id)

  const b = priceFor(film, [earlyBird], TODAY)
  assert.equal(b.final, 120000)
  assert.equal(b.discount, null)
})

test('priceFor applies a fixed-amount Discount only to the Sub-services or Packages it names', () => {
  const offHour = discount({ kind: 'amount', value: 5000, target: { type: 'subServices', ids: ['extra-hour'] } })
  const offSignature = discount({ kind: 'amount', value: 20000, target: { type: 'packages', ids: ['signature'] } })
  const all = [offHour, offSignature]

  assert.equal(priceFor(asSub(sub('extra-hour', 'photography', 15000)), all, TODAY).final, 10000)
  assert.equal(priceFor(asSub(sub('full-day', 'photography', 180000)), all, TODAY).final, 180000)
  assert.equal(priceFor(asPkg({ ...pkg(300000, []), id: 'signature' }), all, TODAY).final, 280000)
  assert.equal(priceFor(asPkg({ ...pkg(200000, []), id: 'essentials' }), all, TODAY).final, 200000)
})

test('a Package follows the Service page it is on, even when it contains items from another Service', () => {
  const weddingOffer = discount({ kind: 'percent', value: 10, target: { type: 'service', service: 'photography' } })
  const videoOffer = discount({ kind: 'percent', value: 50, target: { type: 'service', service: 'video' } })
  const signature = asPkg(pkg(300000, [{ subServiceId: 'wedding-film', quantity: 1 }], 'photography'))

  const r = priceFor(signature, [weddingOffer, videoOffer], TODAY)
  assert.equal(r.final, 270000)
  assert.equal(r.discount?.id, weddingOffer.id)
})

test('priceFor ignores Discounts that have not started, have ended, or are hidden; start and end days count', () => {
  const target = { type: 'service', service: 'photography' } as const
  const fullDay = asSub(sub('full-day', 'photography', 100000))
  const finalWith = (d: Discount) => priceFor(fullDay, [d], TODAY).final

  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, startsOn: '2027-03-16' })), 100000)
  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, endsOn: '2027-03-14' })), 100000)
  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, visible: false })), 100000)

  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, startsOn: TODAY })), 90000)
  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, endsOn: TODAY })), 90000)
  assert.equal(finalWith(discount({ kind: 'percent', value: 10, target, startsOn: '2027-01-01', endsOn: '2027-12-31' })), 90000)
})

test('priceFor uses only the single best Discount, never stacking them', () => {
  const tenPercent = discount({ kind: 'percent', value: 10, target: { type: 'service', service: 'photography' } })
  const twentyThousand = discount({ kind: 'amount', value: 20000, target: { type: 'packages', ids: ['signature'] } })
  const signature = asPkg({ ...pkg(300000, []), id: 'signature' })
  const essentials = asPkg({ ...pkg(150000, []), id: 'signature' })

  // 10% of 300,000 = 30,000 beats 20,000; stacking would give 250,000.
  const big = priceFor(signature, [twentyThousand, tenPercent], TODAY)
  assert.equal(big.final, 270000)
  assert.equal(big.discount?.id, tenPercent.id)

  // 10% of 150,000 = 15,000 loses to 20,000.
  const small = priceFor(essentials, [tenPercent, twentyThousand], TODAY)
  assert.equal(small.final, 130000)
  assert.equal(small.discount?.id, twentyThousand.id)
})

test('priceFor never goes below zero', () => {
  const huge = discount({ kind: 'amount', value: 50000, target: { type: 'subServices', ids: ['extra-hour'] } })
  assert.equal(priceFor(asSub(sub('extra-hour', 'photography', 15000)), [huge], TODAY).final, 0)
})

test('packageSavings compares the prices visitors actually see, after Discounts on both the Package and its items', () => {
  const earlyBird = discount({ kind: 'percent', value: 10, target: { type: 'service', service: 'photography' } })
  const items = [sub('full-day', 'photography', 185000), sub('pre-shoot', 'photography', 55000), sub('wedding-film', 'video', 120000)]
  const essentials = pkg(220000, [{ subServiceId: 'full-day', quantity: 1 }, { subServiceId: 'pre-shoot', quantity: 1 }])
  // Separately: 166,500 + 49,500 = 216,000. Package: 198,000. Saves 18,000.
  assert.equal(packageSavings(essentials, items, [earlyBird], TODAY), 18000)

  // An item from another Service keeps its own Service's price (no Wedding discount on the film).
  const withFilm = pkg(300000, [{ subServiceId: 'pre-shoot', quantity: 1 }, { subServiceId: 'wedding-film', quantity: 1 }])
  // Separately: 49,500 + 120,000 = 169,500. Package: 270,000. No saving.
  assert.equal(packageSavings(withFilm, items, [earlyBird], TODAY), 0)
})

test('todayInColombo gives the Sri Lankan calendar day as YYYY-MM-DD, including just after midnight there', async () => {
  const { todayInColombo } = await import('./day.ts')
  // 19:00 UTC on 13 Dec is 00:30 on 14 Dec in Colombo (UTC+5:30).
  assert.equal(todayInColombo(new Date('2026-12-13T19:00:00Z')), '2026-12-14')
  assert.equal(todayInColombo(new Date('2027-03-05T10:00:00Z')), '2027-03-05')
})

test('a Discount on everything covers every Sub-service and Package, and still loses to a bigger one', () => {
  const blackFriday = discount({ id: 'bf', kind: 'percent', value: 20, target: { type: 'everything' } })
  const film = asSub(sub('wedding-film', 'video', 120000))
  const signature = asPkg({ ...pkg(300000, []), id: 'signature' })
  assert.equal(priceFor(film, [blackFriday], TODAY).final, 96000)
  assert.equal(priceFor(signature, [blackFriday], TODAY).final, 240000)

  const bigger = discount({ id: 'big', kind: 'percent', value: 30, target: { type: 'packages', ids: ['signature'] } })
  const r = priceFor(signature, [blackFriday, bigger], TODAY)
  assert.equal(r.final, 210000)
  assert.equal(r.discount?.id, 'big')
})

const hour = (space: SpaceSlug, price: number): Priceable => ({ kind: 'spaceHour', space, price })
const studioPkg = (id: string, space: SpaceSlug, price: number): Priceable => ({
  kind: 'studioPackage', id, space, name: id, hours: 4, inclusions: [], price, visible: true,
})

test('a Discount on a Space covers its Hourly price and its Studio packages, and no other Space', () => {
  const quiet = discount({ kind: 'percent', value: 10, target: { type: 'space', space: 'audio-studio' } })
  assert.equal(priceFor(hour('audio-studio', 8000), [quiet], TODAY).final, 7200)
  assert.equal(priceFor(studioPkg('album', 'audio-studio', 60000), [quiet], TODAY).final, 54000)
  assert.equal(priceFor(hour('color-wall', 6000), [quiet], TODAY).final, 6000)
  assert.equal(priceFor(asSub(sub('mixing', 'podcast', 20000)), [quiet], TODAY).final, 20000)
})

test('a Discount on chosen Studio packages leaves the Hourly price and other packages alone', () => {
  const offer = discount({ kind: 'amount', value: 5000, target: { type: 'studioPackages', ids: ['half-day'] } })
  assert.equal(priceFor(studioPkg('half-day', 'infinity-room', 45000), [offer], TODAY).final, 40000)
  assert.equal(priceFor(studioPkg('full-day', 'infinity-room', 85000), [offer], TODAY).final, 85000)
  assert.equal(priceFor(hour('infinity-room', 10000), [offer], TODAY).final, 10000)
})

test('a Discount on everything covers Spaces too, and one on a Service or a Package doesn’t', () => {
  const sale = discount({ kind: 'percent', value: 20, target: { type: 'everything' } })
  assert.equal(priceFor(hour('podcast-space', 12000), [sale], TODAY).final, 9600)
  assert.equal(priceFor(studioPkg('episode', 'podcast-space', 28000), [sale], TODAY).final, 22400)

  const others = [
    discount({ kind: 'percent', value: 50, target: { type: 'service', service: 'podcast' } }),
    discount({ kind: 'percent', value: 50, target: { type: 'packages', ids: ['episode'] } }),
  ]
  assert.equal(priceFor(hour('podcast-space', 12000), others, TODAY).final, 12000)
  assert.equal(priceFor(studioPkg('episode', 'podcast-space', 28000), others, TODAY).final, 28000)
})

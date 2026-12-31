import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isPhotoUrl, parseDiscount, parsePackage, parsePrice, parseRewardLevel, parseService, parseSpace, parseStudioPackage, parseSubService } from './validate.ts'

test('parsePrice accepts whole LKR amounts above zero, with or without commas', () => {
  assert.deepEqual(parsePrice('185000'), { ok: true, value: 185000 })
  assert.deepEqual(parsePrice(' 185,000 '), { ok: true, value: 185000 })
  for (const bad of ['', '0', '-5', '12.50', 'abc', '1e5']) {
    assert.equal(parsePrice(bad).ok, false, `"${bad}" should be rejected`)
  }
})

test('parseSubService returns a clean Sub-service, or a message per field', () => {
  const ok = parseSubService({
    service: 'photography', name: '  Extra hour  ', description: 'More time', inclusions: 'One\n\n Two \n',
    price: '15,000', repeatable: 'on', visible: 'on',
  })
  assert.deepEqual(ok, {
    ok: true,
    value: {
      service: 'photography', name: 'Extra hour', description: 'More time', inclusions: ['One', 'Two'],
      price: 15000, repeatable: true, visible: true,
    },
  })

  const bad = parseSubService({ service: 'weddings', name: ' ', description: '', inclusions: '', price: '0' })
  assert.equal(bad.ok, false)
  if (!bad.ok) assert.deepEqual(Object.keys(bad.errors).sort(), ['name', 'price', 'service'])
})

test('parsePackage needs at least one item, whole quantities of 1 or more, and a price', () => {
  const ok = parsePackage({
    service: 'photography', name: 'Signature', description: '', inclusions: '', price: '420000', visible: 'on',
    items: [{ subServiceId: 'wed-full-day', quantity: '1' }, { subServiceId: 'vid-film', quantity: '2' }],
  })
  assert.equal(ok.ok, true)
  if (ok.ok) assert.deepEqual(ok.value.items, [{ subServiceId: 'wed-full-day', quantity: 1 }, { subServiceId: 'vid-film', quantity: 2 }])

  const noItems = parsePackage({ service: 'photography', name: 'X', description: '', inclusions: '', price: '100', items: [] })
  assert.equal(noItems.ok, false)
  if (!noItems.ok) assert.ok(noItems.errors.items)

  const badQty = parsePackage({ service: 'photography', name: 'X', description: '', inclusions: '', price: '100', items: [{ subServiceId: 'a', quantity: '0' }] })
  assert.equal(badQty.ok, false)
})

test('parseDiscount checks percent range, amount, target and that the end is not before the start', () => {
  const base = { name: 'Early-bird', kind: 'percent', value: '10', targetType: 'service', targetService: 'photography', visible: 'on' }
  const ok = parseDiscount({ ...base, startsOn: '2027-01-01', endsOn: '2027-03-31' })
  assert.deepEqual(ok, {
    ok: true,
    value: {
      name: 'Early-bird', kind: 'percent', value: 10, target: { type: 'service', service: 'photography' },
      startsOn: '2027-01-01', endsOn: '2027-03-31', visible: true,
    },
  })

  const noDates = parseDiscount({ ...base, startsOn: '', endsOn: '' })
  assert.equal(noDates.ok, true)
  if (noDates.ok) assert.equal(noDates.value.startsOn, undefined)

  assert.equal(parseDiscount({ ...base, value: '0' }).ok, false)
  assert.equal(parseDiscount({ ...base, value: '101' }).ok, false)
  assert.equal(parseDiscount({ ...base, kind: 'amount', value: '50,000' }).ok, true)
  const backwards = parseDiscount({ ...base, startsOn: '2027-04-01', endsOn: '2027-03-31' })
  assert.equal(backwards.ok, false)
  if (!backwards.ok) assert.ok(backwards.errors.endsOn)

  const noTargets = parseDiscount({ ...base, targetType: 'packages', targetIds: [] })
  assert.equal(noTargets.ok, false)
  const picked = parseDiscount({ ...base, targetType: 'subServices', targetIds: ['wed-album', 'wed-extra-hour'] })
  assert.equal(picked.ok, true)
  if (picked.ok) assert.deepEqual(picked.value.target, { type: 'subServices', ids: ['wed-album', 'wed-extra-hour'] })
})

test('parseService needs a summary, a description and an https cover photo', () => {
  const ok = parseService({ summary: ' Short ', description: 'Long text', coverImage: 'https://x.public.blob.vercel-storage.com/a.jpg' })
  assert.deepEqual(ok, { ok: true, value: { summary: 'Short', description: 'Long text', coverImage: 'https://x.public.blob.vercel-storage.com/a.jpg' } })
  assert.equal(parseService({ summary: 'a', description: 'b', coverImage: '/photos/service-live-events.jpg' }).ok, true)
  assert.equal(parseService({ summary: 'a', description: 'b', coverImage: '/photos/../admin.jpg' }).ok, false)
  const bad = parseService({ summary: '', description: '', coverImage: 'javascript:alert(1)' })
  assert.equal(bad.ok, false)
  if (!bad.ok) assert.deepEqual(Object.keys(bad.errors).sort(), ['coverImage', 'description', 'summary'])
})

test('isPhotoUrl only accepts https photos from hosts the site can display', () => {
  assert.equal(isPhotoUrl('https://abc123.public.blob.vercel-storage.com/imora/a.jpg'), true)
  assert.equal(isPhotoUrl('https://images.unsplash.com/photo-1?w=1600'), true)
  assert.equal(isPhotoUrl('https://evil.example.com/a.jpg'), false)
  assert.equal(isPhotoUrl('http://abc.public.blob.vercel-storage.com/a.jpg'), false)
  assert.equal(isPhotoUrl('https://public.blob.vercel-storage.com.evil.com/a.jpg'), false)
})

test('a Discount can apply to everything, with nothing else to choose', () => {
  const r = parseDiscount({ name: 'Black Friday', kind: 'percent', value: '20', targetType: 'everything', visible: 'on' })
  assert.ok(r.ok)
  assert.deepEqual(r.value.target, { type: 'everything' })
})

test('a Reward level needs whole Points, a percentage from 1 to 100 and a maximum in rupees', () => {
  assert.deepEqual(parseRewardLevel({ points: '10', percent: '15', maxOff: '25,000' }), { ok: true, value: { points: 10, percent: 15, maxOff: 25000 } })
  const bad = parseRewardLevel({ points: '0', percent: '101', maxOff: '' })
  assert.ok(!bad.ok)
  assert.deepEqual(Object.keys(bad.errors).sort(), ['maxOff', 'percent', 'points'])
  assert.equal(parseRewardLevel({ points: '1.5', percent: '15', maxOff: '100' }).ok, false)
})

const blob = 'https://x.public.blob.vercel-storage.com/a.jpg'
const spaceForm = {
  summary: ' Short ', description: 'Long text', inclusions: 'Wi-Fi\n\n Lighting ', hourlyPrice: '12,000',
  photos: ['/spaces/podcast-space.jpg', blob], coverFocus: 'right',
}

test('a Space needs its texts, an Hourly price and at least one photo', () => {
  assert.deepEqual(parseSpace(spaceForm), {
    ok: true,
    value: {
      summary: 'Short', description: 'Long text', inclusions: ['Wi-Fi', 'Lighting'], hourlyPrice: 12000,
      photos: ['/spaces/podcast-space.jpg', blob], coverFocus: 'right',
    },
  })
  const bad = parseSpace({ summary: '', description: ' ', inclusions: '', hourlyPrice: '0', photos: [], coverFocus: 'up' })
  assert.ok(!bad.ok)
  assert.deepEqual(Object.keys(bad.errors).sort(), ['coverFocus', 'description', 'hourlyPrice', 'photos', 'summary'])
})

test('a Space only takes photos the site can display', () => {
  for (const url of ['https://evil.example.com/a.jpg', 'javascript:alert(1)', '/spaces/../admin', '//evil.example.com/a.jpg', '']) {
    const r = parseSpace({ ...spaceForm, photos: [blob, url] })
    assert.ok(!r.ok && r.errors.photos, `"${url}" should be rejected`)
  }
})

test('a Space can’t be saved while a photo is still uploading, so the photo isn’t lost', () => {
  const r = parseSpace({ ...spaceForm, uploading: '1' })
  assert.ok(!r.ok)
  assert.match(r.errors.photos, /still uploading/)
})

test('a Studio package needs a Space, a name, a price and whole hours from 1 to one opening day', () => {
  const form = { space: 'color-wall', name: ' Half day ', hours: '4', inclusions: '2 wall colours', price: '28,000', visible: 'on' }
  assert.deepEqual(parseStudioPackage(form, 12), {
    ok: true,
    value: { space: 'color-wall', name: 'Half day', hours: 4, inclusions: ['2 wall colours'], price: 28000, visible: true },
  })
  for (const hours of ['1', '12']) assert.equal(parseStudioPackage({ ...form, hours }, 12).ok, true, hours)
  assert.equal(parseStudioPackage({ ...form, hours: '12' }, 9).ok, false, 'longer than the studio is open')
  for (const hours of ['', '0', '13', '2.5', 'four']) {
    const r = parseStudioPackage({ ...form, hours }, 12)
    assert.ok(!r.ok && r.errors.hours, `"${hours}" should be rejected`)
  }
  const bad = parseStudioPackage({ space: 'ballroom', name: '', hours: '4', price: '' }, 12)
  assert.ok(!bad.ok)
  assert.deepEqual(Object.keys(bad.errors).sort(), ['name', 'price', 'space'])
})

test('a Discount can apply to a whole Space or to chosen Studio packages', () => {
  const base = { name: 'Quiet week', kind: 'percent', value: '10', visible: 'on' }
  const space = parseDiscount({ ...base, targetType: 'space', targetSpace: 'audio-studio' })
  assert.ok(space.ok)
  assert.deepEqual(space.value.target, { type: 'space', space: 'audio-studio' })
  const picked = parseDiscount({ ...base, targetType: 'studioPackages', targetIds: ['aud-album'] })
  assert.ok(picked.ok)
  assert.deepEqual(picked.value.target, { type: 'studioPackages', ids: ['aud-album'] })

  const noSpace = parseDiscount({ ...base, targetType: 'space', targetSpace: 'photography' })
  assert.ok(!noSpace.ok && noSpace.errors.target)
  const none = parseDiscount({ ...base, targetType: 'studioPackages', targetIds: [] })
  assert.ok(!none.ok)
  assert.match(none.errors.target, /studio package/)
})

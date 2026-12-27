import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findSpace, getSpaces, spaceEnquiry } from './index.ts'

test('the studio has its four Spaces, in the agreed order', () => {
  assert.deepEqual(getSpaces().map((s) => s.name), ['Infinity Room', 'Audio Studio', 'Podcast Space', 'Color Wall'])
})

test('a Space is found by its address, and an unknown address finds nothing', () => {
  assert.equal(findSpace('color-wall')?.name, 'Color Wall')
  assert.equal(findSpace('ballroom'), null)
  assert.equal(findSpace('constructor'), null)
})

test('asking about a Space by the hour names it and its Hourly price', () => {
  const space = findSpace('infinity-room')!
  assert.equal(
    spaceEnquiry(space),
    "Hi Imora, I'd like to hire the Infinity Room.\nPrice: LKR 10,000 per hour\nHours: ___\nPreferred date and start time: ___",
  )
})

test('asking about a Studio package names its hours and Price instead', () => {
  const space = findSpace('podcast-space')!
  const episode = space.packages.find((p) => p.name === 'Episode')!
  assert.equal(
    spaceEnquiry(space, episode),
    "Hi Imora, I'd like to hire the Podcast Space.\nStudio package: Episode, 2 hours, LKR 28,000\nPreferred date and start time: ___",
  )
})

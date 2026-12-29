// ─────────────────────────────────────────────────────────────────────────
// STARTER SPACES. Names, prices, packages and inclusions are the owner's, given
// 2026-12-29. The photos are still PLACEHOLDERS. `npm run db:setup` loads this into
// the database when it has no Spaces yet; the site reads the database, and from then
// on the owner changes it in /admin.
//
// The Hourly price is the owner's "Basic" package of 1 hour, so that isn't listed again.
// ─────────────────────────────────────────────────────────────────────────
import type { Space, SpaceSlug, StudioPackage } from './types.ts'

// Placeholder photos from Unsplash, kept in public/spaces so a slow outside server can't leave a panel blank.
const photos = (slug: SpaceSlug) => [`/spaces/${slug}.jpg`]

export const spaces: Space[] = [
  {
    slug: 'infinity-room',
    name: 'Infinity Wall Studio',
    summary: 'A white wall with no visible corners, for people, products and fashion.',
    description: 'The wall curves into the floor, so there is no edge behind your subject. Use it for portraits, fashion, products and video.',
    photos: photos('infinity-room'),
    coverFocus: 'center',
    inclusions: ['L-shape infinity wall (cyc wall)', '15 ft × 15 ft studio space', '10 ft wall height', 'Professional lighting setup', 'Studio facility access'],
    hourlyPrice: 6000,
  },
  {
    slug: 'audio-studio',
    name: 'Audio Recording Studio',
    summary: 'A soundproof studio for vocals, voice-overs and music.',
    description: 'A soundproof, air-conditioned studio with an audio assistant on site to help. Use it for vocals, voice-overs, audiobooks and instruments.',
    photos: photos('audio-studio'),
    coverFocus: 'center',
    inclusions: ['Soundproof studio', 'Air-conditioned studio', 'Audio assistant (on-site support)'],
    hourlyPrice: 4000,
  },
  {
    slug: 'podcast-space',
    name: 'IMORA Resonance',
    summary: 'Professional lighting and two pod mics, with three cameras if you want to film.',
    description: 'A podcast studio with professional lighting and two pod mics. Pick a package with cameras to film it too. You run the session and leave with your raw recordings.',
    photos: photos('podcast-space'),
    coverFocus: 'right',
    inclusions: ['Professional lighting setup', 'Two pod mics'],
    hourlyPrice: 5000,
  },
  {
    slug: 'color-wall',
    name: 'IMORA Chromatic',
    summary: 'Five colour backdrops for portraits, reels and product shots.',
    description: 'A studio with five colour backdrops, and you can use all of them in every hire. Good for portraits, reels, lookbooks and product shots.',
    photos: photos('color-wall'),
    coverFocus: 'center',
    inclusions: ['Professional studio space', 'All 5 colour backdrops', 'Professional lighting setup'],
    hourlyPrice: 3000,
  },
]

const CAMERAS = ['Three-camera setup']

export const studioPackages: StudioPackage[] = [
  { id: 'inf-creator', space: 'infinity-room', name: 'Creator', hours: 3, inclusions: [], price: 15000, visible: true },
  { id: 'inf-full-day', space: 'infinity-room', name: 'Full Day', hours: 8, inclusions: [], price: 25000, visible: true },
  { id: 'pcs-basic-cameras', space: 'podcast-space', name: 'Basic with cameras', hours: 1, inclusions: CAMERAS, price: 10000, visible: true },
  { id: 'pcs-creator', space: 'podcast-space', name: 'Creator', hours: 3, inclusions: [], price: 12000, visible: true },
  { id: 'pcs-creator-cameras', space: 'podcast-space', name: 'Creator with cameras', hours: 3, inclusions: CAMERAS, price: 20000, visible: true },
  { id: 'pcs-pro', space: 'podcast-space', name: 'Pro', hours: 5, inclusions: [], price: 20000, visible: true },
  { id: 'pcs-pro-cameras', space: 'podcast-space', name: 'Pro with cameras', hours: 5, inclusions: CAMERAS, price: 35000, visible: true },
  { id: 'col-creator', space: 'color-wall', name: 'Creator', hours: 2, inclusions: [], price: 5500, visible: true },
  { id: 'col-pro', space: 'color-wall', name: 'Pro', hours: 5, inclusions: [], price: 12500, visible: true },
  { id: 'col-full-day', space: 'color-wall', name: 'Full Day', hours: 8, inclusions: [], price: 20000, visible: true },
]

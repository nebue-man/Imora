// ─────────────────────────────────────────────────────────────────────────
// STARTER SPACES. The four Spaces are real; every photo, price, package and
// inclusion here is a PLACEHOLDER until the owner sets the real ones in /admin.
// Don't publish them to the live site. `npm run db:setup` loads this into the
// database when it has no Spaces yet; the site reads the database.
// ─────────────────────────────────────────────────────────────────────────
import type { Space, SpaceSlug, StudioPackage } from './types.ts'

// Placeholder photos from Unsplash, kept in public/spaces so a slow outside server can't leave a panel blank.
const photos = (slug: SpaceSlug) => [`/spaces/${slug}.jpg`]

export const spaces: Space[] = [
  {
    slug: 'infinity-room',
    name: 'Infinity Room',
    summary: 'A white room with no visible corners, for people, products and fashion.',
    description: 'The wall curves into the floor, so there is no edge behind your subject. Use it for portraits, fashion, products and video.',
    photos: photos('infinity-room'),
    coverFocus: 'center',
    inclusions: ['White curved backdrop', 'Changing area', 'Power for your own lights', 'Wi-Fi'],
    hourlyPrice: 10000,
  },
  {
    slug: 'audio-studio',
    name: 'Audio Studio',
    summary: 'A quiet, treated room for vocals, voice-overs and music.',
    description: 'A sound-treated room where you run your own recording. Use it for vocals, voice-overs, audiobooks and instruments.',
    photos: photos('audio-studio'),
    coverFocus: 'center',
    inclusions: ['Sound-treated room', 'Audio interface', 'Studio monitors', 'Wi-Fi'],
    hourlyPrice: 8000,
  },
  {
    slug: 'podcast-space',
    name: 'Podcast Space',
    summary: 'A table for four, with room for cameras and clean sound.',
    description: 'A treated room set up for conversation, with seats for four around one table. You run the session and leave with your raw recordings.',
    photos: photos('podcast-space'),
    coverFocus: 'right',
    inclusions: ['Table and four seats', 'Sound-treated walls', 'Lighting', 'Wi-Fi'],
    hourlyPrice: 12000,
  },
  {
    slug: 'color-wall',
    name: 'Color Wall',
    summary: 'A solid wall of colour for portraits, reels and product shots.',
    description: 'One bold colour from edge to edge. Use it for portraits, reels, lookbooks and product shots.',
    photos: photos('color-wall'),
    coverFocus: 'center',
    inclusions: ['The wall in its current colour', 'Power for your own lights', 'Wi-Fi'],
    hourlyPrice: 6000,
  },
]

export const studioPackages: StudioPackage[] = [
  { id: 'inf-half-day', space: 'infinity-room', name: 'Half day', hours: 4, inclusions: ['Lighting kit'], price: 45000, visible: true },
  { id: 'inf-full-day', space: 'infinity-room', name: 'Full day', hours: 8, inclusions: ['Lighting kit', 'Studio assistant'], price: 85000, visible: true },
  { id: 'aud-voice', space: 'audio-studio', name: 'Voice session', hours: 2, inclusions: ['Microphone', 'Headphones'], price: 18000, visible: true },
  { id: 'aud-album', space: 'audio-studio', name: 'Album day', hours: 8, inclusions: ['Full microphone set'], price: 60000, visible: true },
  { id: 'pcs-episode', space: 'podcast-space', name: 'Episode', hours: 2, inclusions: ['3 cameras', '4 microphones'], price: 28000, visible: true },
  { id: 'pcs-series', space: 'podcast-space', name: 'Series day', hours: 8, inclusions: ['3 cameras', '4 microphones'], price: 90000, visible: true },
  { id: 'col-quick', space: 'color-wall', name: 'Quick shoot', hours: 2, inclusions: ['1 wall colour of your choice'], price: 15000, visible: true },
  { id: 'col-half-day', space: 'color-wall', name: 'Half day', hours: 4, inclusions: ['2 wall colours of your choice'], price: 28000, visible: true },
]

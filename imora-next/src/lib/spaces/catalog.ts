// ─────────────────────────────────────────────────────────────────────────
// PLACEHOLDERS. The four Spaces are real; every photo, price, package and
// inclusion here is made up until the owner sends the real ones. Don't publish
// this to the live site. Stage 2 moves it into the database and /admin.
// ─────────────────────────────────────────────────────────────────────────
import type { Space, SpaceSlug } from './types.ts'

// Placeholder photos from Unsplash, kept in public/spaces so a slow outside server can't leave a panel blank.
const img = (slug: SpaceSlug) => `/spaces/${slug}.jpg`

export const spaces: Space[] = [
  {
    slug: 'infinity-room',
    name: 'Infinity Room',
    summary: 'A white room with no visible corners, for people, products and fashion.',
    description: 'The wall curves into the floor, so there is no edge behind your subject. Use it for portraits, fashion, products and video.',
    coverImage: img('infinity-room'),
    inclusions: ['White curved backdrop', 'Changing area', 'Power for your own lights', 'Wi-Fi'],
    hourlyPrice: 10000,
    packages: [
      { id: 'inf-half-day', name: 'Half day', hours: 4, inclusions: ['Lighting kit'], price: 45000 },
      { id: 'inf-full-day', name: 'Full day', hours: 8, inclusions: ['Lighting kit', 'Studio assistant'], price: 85000 },
    ],
  },
  {
    slug: 'audio-studio',
    name: 'Audio Studio',
    summary: 'A quiet, treated room for vocals, voice-overs and music.',
    description: 'A sound-treated room where you run your own recording. Use it for vocals, voice-overs, audiobooks and instruments.',
    coverImage: img('audio-studio'),
    inclusions: ['Sound-treated room', 'Audio interface', 'Studio monitors', 'Wi-Fi'],
    hourlyPrice: 8000,
    packages: [
      { id: 'aud-voice', name: 'Voice session', hours: 2, inclusions: ['Microphone', 'Headphones'], price: 18000 },
      { id: 'aud-album', name: 'Album day', hours: 8, inclusions: ['Full microphone set'], price: 60000 },
    ],
  },
  {
    slug: 'podcast-space',
    name: 'Podcast Space',
    summary: 'A table for four, with room for cameras and clean sound.',
    description: 'A treated room set up for conversation, with seats for four around one table. You run the session and leave with your raw recordings.',
    coverImage: img('podcast-space'),
    coverFocus: '72% 50%',
    inclusions: ['Table and four seats', 'Sound-treated walls', 'Lighting', 'Wi-Fi'],
    hourlyPrice: 12000,
    packages: [
      { id: 'pcs-episode', name: 'Episode', hours: 2, inclusions: ['3 cameras', '4 microphones'], price: 28000 },
      { id: 'pcs-series', name: 'Series day', hours: 8, inclusions: ['3 cameras', '4 microphones'], price: 90000 },
    ],
  },
  {
    slug: 'color-wall',
    name: 'Color Wall',
    summary: 'A solid wall of colour for portraits, reels and product shots.',
    description: 'One bold colour from edge to edge. Use it for portraits, reels, lookbooks and product shots.',
    coverImage: img('color-wall'),
    inclusions: ['The wall in its current colour', 'Power for your own lights', 'Wi-Fi'],
    hourlyPrice: 6000,
    packages: [
      { id: 'col-quick', name: 'Quick shoot', hours: 2, inclusions: ['1 wall colour of your choice'], price: 15000 },
      { id: 'col-half-day', name: 'Half day', hours: 4, inclusions: ['2 wall colours of your choice'], price: 28000 },
    ],
  },
]

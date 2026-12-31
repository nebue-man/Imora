// ─────────────────────────────────────────────────────────────────────────
// STARTER CATALOG. The six Services and their Sub-service names are Imora's
// real offer (2026-12-19). Every price and description is a PLACEHOLDER for
// layout and testing: the owner sets the real ones in /admin.
// This data is loaded into the database by `npm run db:setup` (empty database)
// or `npm run db:replace-catalog` (wipes the catalog tables first,
// but never the Spaces, whose starter data is in ../spaces/catalog.ts).
// Prices are fixed amounts in LKR and are final (no tax line).
// ─────────────────────────────────────────────────────────────────────────
import { spaces, studioPackages } from '../spaces/catalog.ts'
import type { Catalog } from './types.ts'

export const catalog: Catalog = {
  services: [
    {
      slug: 'photography',
      name: 'Photography Production',
      summary: 'Portraits, products, fashion and events.',
      description: 'Photography for people, products and brands: portraits, product sets, fashion and model shoots, corporate work, events, birthdays and bridal sessions.',
      coverImage: '/photos/card-photography.jpg',
    },
    {
      slug: 'video',
      name: 'Video Production',
      summary: 'Adverts, brand films and music videos.',
      description: 'Video from the first idea to the final cut: TV commercials and adverts, corporate and promotional videos, brand films, music videos, event videography and drone shots.',
      coverImage: '/photos/card-video.jpg',
    },
    {
      slug: 'podcast',
      name: 'Podcast & Audio Production',
      summary: 'Podcasts, voice-overs and interviews.',
      description: 'Podcasts and audio recorded in our studio: single-mic or multi-camera podcast episodes, voice-overs, interviews, audio recording, editing and mixing.',
      coverImage: '/photos/card-podcast.jpg',
    },
    {
      slug: 'post-production',
      name: 'Post-Production',
      summary: 'Editing, colour, sound and retouching.',
      description: 'Send us your footage or photos and we finish them: video and wedding film editing, colour grading, motion graphics and animation, sound design and photo retouching.',
      coverImage: '/photos/card-post-production.jpg',
    },
    {
      slug: 'social-media',
      name: 'Social Media & Digital Marketing',
      summary: 'Reels, content plans and ads.',
      description: 'Content and campaigns for your social channels: account management, reels and short-form video, content strategy, social media ads, brand promotion and monthly content packages.',
      coverImage: '/photos/card-social-media.jpg',
    },
    {
      slug: 'live-events',
      name: 'Event & Live Production',
      summary: 'Event coverage and live streaming.',
      description: 'Media for events from start to finish: corporate event coverage, live streaming, multi-camera production, highlight videos, stage and promotional content.',
      coverImage: '/photos/card-live-events.jpg',
    },
  ],

  subServices: [
    // Photography Production
    { id: 'pho-portrait', service: 'photography', name: 'Professional portrait photography', description: 'Individual, couple or family portraits, in studio or on location.', inclusions: [], price: 25000, repeatable: false, visible: true },
    { id: 'pho-product', service: 'photography', name: 'Product photography', description: 'Booked per product.', inclusions: [], price: 4500, repeatable: true, visible: true },
    { id: 'pho-fashion', service: 'photography', name: 'Fashion & model photography', description: 'Lookbooks, portfolios and campaign shoots.', inclusions: [], price: 60000, repeatable: false, visible: true },
    { id: 'pho-corporate', service: 'photography', name: 'Corporate photography', description: 'Staff headshots, offices and company events.', inclusions: [], price: 45000, repeatable: false, visible: true },
    { id: 'pho-event', service: 'photography', name: 'Event photography', description: 'Launches, conferences, parties and functions.', inclusions: [], price: 60000, repeatable: false, visible: true },
    { id: 'pho-birthday-bridal', service: 'photography', name: 'Birthday & bridal shoots', description: 'Birthday sessions and bridal portraits.', inclusions: [], price: 40000, repeatable: false, visible: true },

    // Video Production
    { id: 'vid-tvc', service: 'video', name: 'TV commercials & advertisements', description: 'Adverts for TV, cinema and online.', inclusions: [], price: 450000, repeatable: false, visible: true },
    { id: 'vid-corporate', service: 'video', name: 'Corporate & promotional videos', description: 'Company profiles, explainers and promos.', inclusions: [], price: 180000, repeatable: false, visible: true },
    { id: 'vid-brand', service: 'video', name: 'Brand videos', description: 'Short brand films for web and social.', inclusions: [], price: 220000, repeatable: false, visible: true },
    { id: 'vid-music', service: 'video', name: 'Music videos', description: 'Concept, shoot and edit.', inclusions: [], price: 250000, repeatable: false, visible: true },
    { id: 'vid-event', service: 'video', name: 'Event videography', description: 'Filming of your event, edited into one video.', inclusions: [], price: 90000, repeatable: false, visible: true },
    { id: 'vid-drone', service: 'video', name: 'Drone cinematography', description: 'Aerial footage, weather and permits allowing.', inclusions: [], price: 35000, repeatable: false, visible: true },

    // Podcast & Audio Production
    { id: 'pod-recording', service: 'podcast', name: 'Podcast recording', description: 'Booked per episode.', inclusions: [], price: 15000, repeatable: true, visible: true },
    { id: 'pod-multicam', service: 'podcast', name: 'Multi-camera podcast production', description: 'Audio and video of every speaker. Booked per episode.', inclusions: [], price: 35000, repeatable: true, visible: true },
    { id: 'pod-audio', service: 'podcast', name: 'Audio recording', description: 'Recorded by our engineer. Booked per studio hour.', inclusions: [], price: 8000, repeatable: true, visible: true },
    { id: 'pod-voiceover', service: 'podcast', name: 'Voice-over recording', description: 'Booked per script.', inclusions: [], price: 10000, repeatable: true, visible: true },
    { id: 'pod-mixing', service: 'podcast', name: 'Audio editing & mixing', description: 'Booked per track or episode.', inclusions: [], price: 12000, repeatable: true, visible: true },
    { id: 'pod-interview', service: 'podcast', name: 'Interview production', description: 'Recorded and edited interviews.', inclusions: [], price: 45000, repeatable: false, visible: true },

    // Post-Production
    { id: 'post-video-edit', service: 'post-production', name: 'Professional video editing', description: 'Booked per finished video.', inclusions: [], price: 30000, repeatable: true, visible: true },
    { id: 'post-wedding-film', service: 'post-production', name: 'Wedding film editing', description: 'Your wedding footage edited into a finished film.', inclusions: [], price: 75000, repeatable: false, visible: true },
    { id: 'post-grading', service: 'post-production', name: 'Colour grading', description: 'Booked per video.', inclusions: [], price: 25000, repeatable: true, visible: true },
    { id: 'post-motion', service: 'post-production', name: 'Motion graphics & animation', description: 'Titles, logos and animated graphics.', inclusions: [], price: 40000, repeatable: true, visible: true },
    { id: 'post-sound', service: 'post-production', name: 'Sound design', description: 'Effects, music and a clean final mix.', inclusions: [], price: 30000, repeatable: true, visible: true },
    { id: 'post-retouch', service: 'post-production', name: 'Photo retouching', description: 'Booked per image.', inclusions: [], price: 2500, repeatable: true, visible: true },

    // Social Media & Digital Marketing
    { id: 'soc-management', service: 'social-media', name: 'Social media management', description: 'Booked per month.', inclusions: [], price: 75000, repeatable: true, visible: true },
    { id: 'soc-reels', service: 'social-media', name: 'Reels & short-form content', description: 'Booked per reel.', inclusions: [], price: 15000, repeatable: true, visible: true },
    { id: 'soc-strategy', service: 'social-media', name: 'Content strategy', description: 'A plan for what to post, where and when.', inclusions: [], price: 50000, repeatable: false, visible: true },
    { id: 'soc-ads', service: 'social-media', name: 'Social media advertising', description: 'Booked per month. Ad spend is separate.', inclusions: [], price: 40000, repeatable: true, visible: true },
    { id: 'soc-promotion', service: 'social-media', name: 'Brand promotion', description: 'A campaign to launch or promote your brand.', inclusions: [], price: 90000, repeatable: false, visible: true },
    { id: 'soc-monthly', service: 'social-media', name: 'Monthly content package', description: 'Photos and videos for your channels. Booked per month.', inclusions: [], price: 120000, repeatable: true, visible: true },

    // Event & Live Production
    { id: 'live-corporate', service: 'live-events', name: 'Corporate event coverage', description: 'Photo and video coverage of your event.', inclusions: [], price: 120000, repeatable: false, visible: true },
    { id: 'live-streaming', service: 'live-events', name: 'Live streaming', description: 'Your event streamed live online.', inclusions: [], price: 150000, repeatable: false, visible: true },
    { id: 'live-multicam', service: 'live-events', name: 'Multi-camera production', description: 'Several cameras, switched live or edited after.', inclusions: [], price: 200000, repeatable: false, visible: true },
    { id: 'live-highlights', service: 'live-events', name: 'Event highlight video', description: 'A short edit of the best moments.', inclusions: [], price: 50000, repeatable: false, visible: true },
    { id: 'live-stage', service: 'live-events', name: 'Stage & promotional content', description: 'Screen visuals and promo clips for your event.', inclusions: [], price: 60000, repeatable: false, visible: true },
    { id: 'live-complete', service: 'live-events', name: 'Complete event media production', description: 'Coverage, streaming and highlights, run as one job.', inclusions: [], price: 350000, repeatable: false, visible: true },
  ],

  // No Packages or Discounts yet: the owner adds them in /admin.
  packages: [],
  discounts: [],

  spaces,
  studioPackages,
}

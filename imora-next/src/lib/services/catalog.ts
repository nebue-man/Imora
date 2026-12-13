// ─────────────────────────────────────────────────────────────────────────
// PLACEHOLDER CATALOG. Every name, description, price and discount below
// is made up for layout and testing. Replace it with Imora's real offers.
// From Stage 3 this data moves into the database and is edited in /admin.
// Prices are fixed amounts in LKR and are final (no tax line).
// ─────────────────────────────────────────────────────────────────────────
import type { Catalog } from './types.ts'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1800&q=80`

export const catalog: Catalog = {
  services: [
    {
      slug: 'wedding',
      name: 'Wedding',
      summary: 'Full-day coverage from getting-ready to reception, delivered as one considered, editorial story.',
      description: 'From the poruwa to the last dance, we cover your day as one continuous story — quietly, patiently, and with an eye for the moments nobody posed for.',
      coverImage: img('photo-1519741497674-611481863552'),
    },
    {
      slug: 'portrait',
      name: 'Portrait',
      summary: 'Individual, couple and family portraits shot on location or in studio, with a natural, unposed feel.',
      description: 'Portraits that look like you on a good day. Shot in our studio or somewhere that matters to you, with direction that never feels stiff.',
      coverImage: img('photo-1544005313-94ddf0286df2'),
    },
    {
      slug: 'product',
      name: 'Product',
      summary: 'Clean, considered product sets built on controlled light and honest colour.',
      description: 'Product photography for catalogues, marketplaces and campaigns — consistent light, accurate colour and files ready for every platform.',
      coverImage: img('photo-1523275335684-37898b6baf30'),
    },
    {
      slug: 'event',
      name: 'Event',
      summary: 'Live coverage of launches, functions and corporate days — unobtrusive, and delivered fast.',
      description: 'Launches, conferences, parties and functions, covered without getting in the way. Same-day highlights available for social.',
      coverImage: img('photo-1470229722913-7c0e2dbbafd3'),
    },
    {
      slug: 'commercial',
      name: 'Commercial',
      summary: 'Campaign and brand imagery made to work across print, social and everything in between.',
      description: 'Campaign and brand imagery planned around where it will live — billboards, packaging, social and web — with usage rights included.',
      coverImage: img('photo-1533928298208-27ff66555d8d'),
    },
    {
      slug: 'videography',
      name: 'Videography',
      summary: 'Films and motion work — wedding films, brand pieces and social cuts, shot and graded in house.',
      description: 'Wedding films, brand pieces and short social cuts. Shot, edited and colour-graded in house, with licensed music.',
      coverImage: img('photo-1485846234645-a62644f84728'),
    },
  ],

  subServices: [
    // Wedding
    { id: 'wed-full-day', service: 'wedding', name: 'Full-day wedding coverage', description: 'Up to 10 hours with two photographers, from getting ready to reception.', inclusions: ['400+ edited photos', 'Private online gallery'], price: 185000, repeatable: false, visible: true },
    { id: 'wed-half-day', service: 'wedding', name: 'Half-day coverage', description: 'Up to 5 hours with one photographer — ideal for registrations and homecomings.', inclusions: ['200+ edited photos', 'Private online gallery'], price: 95000, repeatable: false, visible: true },
    { id: 'wed-pre-shoot', service: 'wedding', name: 'Pre-wedding shoot', description: 'A relaxed 3-hour session at a location of your choice.', inclusions: ['60 edited photos'], price: 55000, repeatable: false, visible: true },
    { id: 'wed-album', service: 'wedding', name: 'Signature album', description: '12×12 inch lay-flat album, 40 pages, linen cover.', inclusions: ['Design and two revision rounds'], price: 65000, repeatable: true, visible: true },
    { id: 'wed-extra-hour', service: 'wedding', name: 'Extra hour of coverage', description: 'Extend the day when the celebrations run late.', inclusions: [], price: 15000, repeatable: true, visible: true },

    // Portrait
    { id: 'por-studio', service: 'portrait', name: 'Studio portrait session', description: '1 hour in our studio, up to 2 outfit changes.', inclusions: ['15 edited photos'], price: 25000, repeatable: false, visible: true },
    { id: 'por-location', service: 'portrait', name: 'Location portrait session', description: '2 hours at a location of your choice within Colombo.', inclusions: ['25 edited photos'], price: 40000, repeatable: false, visible: true },
    { id: 'por-family', service: 'portrait', name: 'Family session', description: 'Up to 8 people, at home or outdoors.', inclusions: ['30 edited photos'], price: 45000, repeatable: false, visible: true },
    { id: 'por-extra-edits', service: 'portrait', name: 'Extra edited photos (pack of 10)', description: 'Add more favourites from your session.', inclusions: [], price: 8000, repeatable: true, visible: true },

    // Product
    { id: 'pro-white', service: 'product', name: 'White-background product shots', description: 'Per product, three angles, marketplace-ready.', inclusions: ['3 edited photos per product'], price: 4500, repeatable: true, visible: true },
    { id: 'pro-styled', service: 'product', name: 'Styled product scene', description: 'Per scene, with props and set styling.', inclusions: ['2 edited photos per scene'], price: 18000, repeatable: true, visible: true },
    { id: 'pro-day', service: 'product', name: 'Full studio day', description: 'Up to 8 hours of studio time with lighting and a stylist.', inclusions: ['Up to 60 edited photos'], price: 150000, repeatable: false, visible: true },

    // Event
    { id: 'eve-half', service: 'event', name: 'Half-day event coverage', description: 'Up to 4 hours with one photographer.', inclusions: ['150+ edited photos'], price: 60000, repeatable: false, visible: true },
    { id: 'eve-full', service: 'event', name: 'Full-day event coverage', description: 'Up to 8 hours with one photographer.', inclusions: ['300+ edited photos'], price: 110000, repeatable: false, visible: true },
    { id: 'eve-same-day', service: 'event', name: 'Same-day highlights', description: '20 edited photos delivered on the day for social.', inclusions: [], price: 25000, repeatable: false, visible: true },
    { id: 'eve-second', service: 'event', name: 'Second photographer', description: 'An extra photographer for the full booking.', inclusions: [], price: 35000, repeatable: false, visible: true },

    // Commercial
    { id: 'com-half', service: 'commercial', name: 'Half-day campaign shoot', description: 'Up to 4 hours on set, one look or location.', inclusions: ['20 edited photos', '1-year usage rights'], price: 175000, repeatable: false, visible: true },
    { id: 'com-full', service: 'commercial', name: 'Full-day campaign shoot', description: 'Up to 8 hours on set, multiple looks or locations.', inclusions: ['45 edited photos', '1-year usage rights'], price: 320000, repeatable: false, visible: true },
    { id: 'com-retouch', service: 'commercial', name: 'High-end retouching', description: 'Per image, for print and billboard use.', inclusions: [], price: 9000, repeatable: true, visible: true },

    // Videography
    { id: 'vid-wedding-film', service: 'videography', name: 'Wedding film', description: 'A 6–8 minute film of your day, plus the full ceremony edit.', inclusions: ['Licensed music', '60-second social teaser'], price: 165000, repeatable: false, visible: true },
    { id: 'vid-brand', service: 'videography', name: 'Brand film', description: 'A 60–90 second piece for web and social.', inclusions: ['Licensed music', 'Two revision rounds'], price: 220000, repeatable: false, visible: true },
    { id: 'vid-social', service: 'videography', name: 'Social cut', description: 'A 15–30 second vertical edit.', inclusions: [], price: 30000, repeatable: true, visible: true },
    { id: 'vid-drone', service: 'videography', name: 'Drone footage', description: 'Aerial shots, weather and permits allowing.', inclusions: [], price: 35000, repeatable: false, visible: true },
  ],

  packages: [
    {
      id: 'wed-essentials', service: 'wedding', name: 'Essentials',
      description: 'The full day, beautifully covered.',
      items: [{ subServiceId: 'wed-full-day', quantity: 1 }, { subServiceId: 'wed-pre-shoot', quantity: 1 }],
      inclusions: ['Private online gallery'], price: 220000, visible: true,
    },
    {
      id: 'wed-signature', service: 'wedding', name: 'Signature',
      description: 'Photos, a film and an album to hand down.',
      items: [
        { subServiceId: 'wed-full-day', quantity: 1 },
        { subServiceId: 'wed-pre-shoot', quantity: 1 },
        { subServiceId: 'wed-album', quantity: 1 },
        { subServiceId: 'vid-wedding-film', quantity: 1 },
      ],
      inclusions: ['Private online gallery', '60-second social teaser'], price: 420000, visible: true,
    },
    {
      id: 'por-together', service: 'portrait', name: 'Together',
      description: 'A family session plus a couple portrait on location.',
      items: [{ subServiceId: 'por-family', quantity: 1 }, { subServiceId: 'por-location', quantity: 1 }],
      inclusions: [], price: 75000, visible: true,
    },
    {
      id: 'pro-starter', service: 'product', name: 'Shop starter',
      description: 'Twenty products on white plus two styled scenes for your banner.',
      items: [{ subServiceId: 'pro-white', quantity: 20 }, { subServiceId: 'pro-styled', quantity: 2 }],
      inclusions: [], price: 110000, visible: true,
    },
    {
      id: 'eve-launch', service: 'event', name: 'Launch night',
      description: 'Full coverage with same-day highlights for social.',
      items: [{ subServiceId: 'eve-full', quantity: 1 }, { subServiceId: 'eve-same-day', quantity: 1 }, { subServiceId: 'vid-social', quantity: 1 }],
      inclusions: [], price: 150000, visible: true,
    },
    {
      id: 'com-campaign', service: 'commercial', name: 'Campaign',
      description: 'A full shoot day with a brand film from the same set.',
      items: [{ subServiceId: 'com-full', quantity: 1 }, { subServiceId: 'vid-brand', quantity: 1 }],
      inclusions: ['1-year usage rights'], price: 490000, visible: true,
    },
    {
      id: 'vid-story', service: 'videography', name: 'Story',
      description: 'Wedding film with drone and two social cuts.',
      items: [{ subServiceId: 'vid-wedding-film', quantity: 1 }, { subServiceId: 'vid-drone', quantity: 1 }, { subServiceId: 'vid-social', quantity: 2 }],
      inclusions: ['Licensed music'], price: 230000, visible: true,
    },
  ],

  discounts: [
    {
      id: 'early-bird-2027', name: 'Early-bird 2027', kind: 'percent', value: 10,
      target: { type: 'service', service: 'wedding' },
      startsOn: '2026-12-01', endsOn: '2027-03-31', visible: true,
    },
    {
      id: 'signature-launch', name: 'Signature launch offer', kind: 'amount', value: 50000,
      target: { type: 'packages', ids: ['wed-signature'] },
      endsOn: '2027-01-31', visible: true,
    },
  ],
}

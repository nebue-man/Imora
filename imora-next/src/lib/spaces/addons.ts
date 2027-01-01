import type { SpaceSlug } from './types.ts'

/** Something extra a customer can ask for with a hire. Not an Inclusion, which comes with every hire. */
export interface Addon {
  name: string
  description: string
  /** LKR. */
  price: number
  per: 'per hour' | 'per booking'
}

// PLACEHOLDERS (2027-01-01): the owner will give the real list and prices. A Space that isn't here shows no Add-ons.
export const ADDONS: Partial<Record<SpaceSlug, Addon[]>> = {
  'infinity-room': [
    { name: 'Coloured backdrop paper', description: 'A paper roll in one colour, set up in front of the wall.', price: 2500, per: 'per booking' },
    { name: 'Extra studio light', description: 'One more light with a softbox, next to the standard setup.', price: 1500, per: 'per booking' },
    { name: 'Studio assistant', description: 'Someone to help with lights and changes during your session.', price: 1000, per: 'per hour' },
    { name: 'Clothes rail and steamer', description: 'For shoots with several outfits.', price: 1000, per: 'per booking' },
  ],
  'color-wall': [
    { name: 'Props and furniture', description: 'Stools, cubes and small props to use in front of the backdrops.', price: 2000, per: 'per booking' },
    { name: 'Extra studio light', description: 'One more light with a softbox, next to the standard setup.', price: 1500, per: 'per booking' },
    { name: 'Studio assistant', description: 'Someone to help with lights and backdrop changes during your session.', price: 1000, per: 'per hour' },
    { name: 'Clothes rail and steamer', description: 'For shoots with several outfits.', price: 1000, per: 'per booking' },
  ],
}

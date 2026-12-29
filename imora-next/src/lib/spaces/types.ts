// Domain types for the studio's Spaces. Vocabulary follows /GLOSSARY.md.

export const SPACE_SLUGS = ['infinity-room', 'audio-studio', 'podcast-space', 'color-wall'] as const

export type SpaceSlug = (typeof SPACE_SLUGS)[number]

export function isSpaceSlug(s: string): s is SpaceSlug {
  return (SPACE_SLUGS as readonly string[]).includes(s)
}

/** The shortest hire. The longest is one opening day (longestHire in calendar/rules.ts). */
export const MIN_HOURS = 1

/** "1 hour", "3 hours" */
export const hoursText = (n: number) => `${n} hour${n === 1 ? '' : 's'}`

/** What a Space is, where its name alone doesn't say. */
export const SPACE_KIND: Partial<Record<SpaceSlug, string>> = {
  'podcast-space': 'Podcast Studio',
  'color-wall': 'Colour Backdrop Studio',
}

/** A Space's name inside a sentence: "the Infinity Wall Studio", but "IMORA Chromatic". */
export const theSpace = (name: string) => (name.startsWith('IMORA ') ? name : `the ${name}`)

/** Which part of the cover photo to keep where it is cropped narrow. */
export const COVER_FOCUSES = ['left', 'center', 'right'] as const
export type CoverFocus = (typeof COVER_FOCUSES)[number]
/** As CSS object-position. Left and right stop short of the edge, where a photo rarely has its subject. */
export const COVER_POSITION: Record<CoverFocus, string> = { left: '25% 50%', center: '50% 50%', right: '75% 50%' }

/** A set number of hours in one Space plus Inclusions, at one Price. */
export interface StudioPackage {
  id: string
  space: SpaceSlug
  name: string
  hours: number
  inclusions: string[]
  /** Fixed price in LKR. */
  price: number
  visible: boolean
}

export interface Space {
  slug: SpaceSlug
  name: string
  /** One line for the panel on /studio. */
  summary: string
  /** Longer intro at the top of the Space page. */
  description: string
  /** At least one. The first is the cover. */
  photos: string[]
  coverFocus: CoverFocus
  /** What comes with every hire, by the hour or as a package. */
  inclusions: string[]
  /** LKR for one hour. */
  hourlyPrice: number
}

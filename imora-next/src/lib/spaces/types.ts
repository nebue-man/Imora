export type SpaceSlug = 'infinity-room' | 'audio-studio' | 'podcast-space' | 'color-wall'

/** A set number of hours in one Space plus Inclusions, at one Price. */
export interface StudioPackage {
  id: string
  name: string
  hours: number
  inclusions: string[]
  /** Fixed price in LKR. */
  price: number
}

export interface Space {
  slug: SpaceSlug
  name: string
  /** One line for the panel on /studio. */
  summary: string
  /** Longer intro at the top of the Space page. */
  description: string
  coverImage: string
  /** Which part of the photo to keep in a narrow panel (CSS object-position). */
  coverFocus?: string
  /** What comes with every hire, by the hour or as a package. */
  inclusions: string[]
  /** LKR for one hour. */
  hourlyPrice: number
  packages: StudioPackage[]
}

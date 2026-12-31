// Domain types for Service pages, and the Catalog they share with the Spaces. Vocabulary follows /GLOSSARY.md.
import type { Space, SpaceSlug, StudioPackage } from '../spaces/types.ts'

export const SERVICE_SLUGS = [
  'photography',
  'video',
  'podcast',
  'post-production',
  'social-media',
  'live-events',
] as const

export type ServiceSlug = (typeof SERVICE_SLUGS)[number]

export function isServiceSlug(s: string): s is ServiceSlug {
  return (SERVICE_SLUGS as readonly string[]).includes(s)
}

/** A calendar day as 'YYYY-MM-DD'. */
export type Day = string

export interface Service {
  slug: ServiceSlug
  name: string
  /** One line for the card on the Services screen. */
  summary: string
  /** Longer intro at the top of the Service page. */
  description: string
  coverImage: string
}

export interface SubService {
  id: string
  service: ServiceSlug
  name: string
  description: string
  inclusions: string[]
  /** In LKR, for the Admin only: visitors never see it. */
  price: number
  /** Can be added to a Basket more than once (shows a quantity). */
  repeatable: boolean
  visible: boolean
}

export interface PackageItem {
  subServiceId: string
  quantity: number
}

export interface Package {
  id: string
  /** The Service page this Package appears on. Its Discounts apply to it. */
  service: ServiceSlug
  name: string
  description: string
  items: PackageItem[]
  inclusions: string[]
  /** In LKR, for the Admin only: visitors never see it. */
  price: number
  image?: string
  visible: boolean
}

export type DiscountTarget =
  | { type: 'everything' }
  | { type: 'service'; service: ServiceSlug }
  | { type: 'subServices'; ids: string[] }
  | { type: 'packages'; ids: string[] }
  /** Its Hourly price and all its Studio packages. */
  | { type: 'space'; space: SpaceSlug }
  | { type: 'studioPackages'; ids: string[] }

/** What each kind of target that lists items calls one of them, in the Admin. */
export const TARGET_NOUN = { subServices: 'sub-service', packages: 'package', studioPackages: 'studio package' } as const

export interface Discount {
  id: string
  name: string
  kind: 'percent' | 'amount'
  /** Percent (e.g. 10) or LKR amount (e.g. 20000). */
  value: number
  target: DiscountTarget
  /** First day it applies, inclusive. */
  startsOn?: Day
  /** Last day it applies, inclusive. */
  endsOn?: Day
  visible: boolean
}

export interface Catalog {
  services: Service[]
  subServices: SubService[]
  packages: Package[]
  spaces: Space[]
  studioPackages: StudioPackage[]
  discounts: Discount[]
}

/** What the browser gets: everything the Basket needs, without the prices of Services. */
export type BasketCatalog = Omit<Catalog, 'subServices' | 'packages'> & {
  subServices: Omit<SubService, 'price'>[]
  packages: Omit<Package, 'price'>[]
}

/** Something that can be priced: a Sub-service, a Package, one hour in a Space or a Studio package. */
export type Priceable =
  | ({ kind: 'subService' } & SubService)
  | ({ kind: 'package' } & Package)
  | { kind: 'spaceHour'; space: SpaceSlug; price: number }
  | ({ kind: 'studioPackage' } & StudioPackage)

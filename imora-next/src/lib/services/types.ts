// Domain types for Service pages. Vocabulary follows /GLOSSARY.md.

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
  /** Fixed price in LKR. */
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
  /** Fixed price in LKR. */
  price: number
  image?: string
  visible: boolean
}

export type DiscountTarget =
  | { type: 'everything' }
  | { type: 'service'; service: ServiceSlug }
  | { type: 'subServices'; ids: string[] }
  | { type: 'packages'; ids: string[] }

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
  discounts: Discount[]
}

/** Something that can be priced: a Sub-service or a Package. */
export type Priceable =
  | ({ kind: 'subService' } & SubService)
  | ({ kind: 'package' } & Package)

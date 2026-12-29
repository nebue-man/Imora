// The studio's four Spaces with today's prices, loaded live from the database
// (services/repo.ts). See docs/studio-spaces-plan.md. Vocabulary follows /GLOSSARY.md.
import { studioHours } from '../calendar/db.ts'
import { openingText } from '../calendar/rules.ts'
import { discountLabel } from '../services/basket.ts'
import { todayInColombo } from '../services/day.ts'
import { formatLKR, isActive, priceFor, type PriceResult } from '../services/pricing.ts'
import { loadCatalog } from '../services/repo.ts'
import type { Day, Discount } from '../services/types.ts'
import { theSpace, type Space, type SpaceSlug, type StudioPackage } from './types.ts'

export * from './types.ts'

export interface PricedSpace extends Space {
  /** One hour, after its best Discount. */
  hourly: PriceResult
}

export interface PricedStudioPackage extends StudioPackage {
  pricing: PriceResult
}

export interface SpacePageData {
  space: PricedSpace
  packages: PricedStudioPackage[]
  /** When the studio is open, as a sentence. */
  opening: string
  /** Active Discounts that touch something on this page. */
  discounts: Discount[]
}

const priced = (s: Space, discounts: Discount[], today: Day): PricedSpace => ({
  ...s,
  hourly: priceFor({ kind: 'spaceHour', space: s.slug, price: s.hourlyPrice }, discounts, today),
})

export async function getSpaces(today: Day = todayInColombo()): Promise<PricedSpace[]> {
  const { spaces, discounts } = await loadCatalog()
  return spaces.map((s) => priced(s, discounts, today))
}

export async function getSpacePage(slug: SpaceSlug, today: Day = todayInColombo()): Promise<SpacePageData | null> {
  const [catalog, studio] = await Promise.all([loadCatalog(), studioHours()])
  const found = catalog.spaces.find((s) => s.slug === slug)
  if (!found) return null

  const space = priced(found, catalog.discounts, today)
  // Plain packages first, then those that add something, each shortest first.
  const packages = catalog.studioPackages
    .filter((p) => p.space === slug && p.visible)
    .map((p) => ({ ...p, pricing: priceFor({ kind: 'studioPackage', ...p }, catalog.discounts, today) }))
    .sort((a, b) => Number(a.inclusions.length > 0) - Number(b.inclusions.length > 0))

  const used = new Set([space.hourly, ...packages.map((p) => p.pricing)].map((p) => p.discount?.id))
  return { space, packages, opening: openingText(studio, today), discounts: catalog.discounts.filter((d) => isActive(d, today) && used.has(d.id)) }
}

/** The WhatsApp message for asking about a Space. */
export function spaceEnquiry(space: PricedSpace): string {
  const { original, final, discount } = space.hourly
  return [
    `Hi Imora, I'd like to hire ${theSpace(space.name)}.`,
    `Price: ${formatLKR(original)} per hour${discount ? ` (${discountLabel(discount)}: ${formatLKR(final)})` : ''}`,
    'Hours: ___',
    'Preferred date and start time: ___',
  ].join('\n')
}

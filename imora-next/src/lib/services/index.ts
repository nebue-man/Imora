// Read access to the Service catalog, loaded live from the database (repo.ts).
import { loadCatalog } from './repo.ts'
import { isActive, packageSavings, priceFor, type PriceResult } from './pricing.ts'
import { SERVICE_SLUGS, type Day, type Discount, type Package, type Service, type ServiceSlug, type SubService } from './types.ts'

export * from './types.ts'
export { formatLKR, type PriceResult } from './pricing.ts'

import { todayInColombo } from './day.ts'
export { todayInColombo }

export async function getServices(): Promise<Service[]> {
  return (await loadCatalog()).services
}

export interface PricedSubService extends SubService {
  pricing: PriceResult
}

export interface PricedPackage extends Package {
  pricing: PriceResult
  savings: number
  /** The Package's items with names, for "What's inside". */
  contents: { name: string; quantity: number }[]
}

export interface ServicePageData {
  service: Service
  subServices: PricedSubService[]
  packages: PricedPackage[]
  /** Active Discounts that touch something on this page. */
  discounts: Discount[]
}

export async function getServicePage(slug: ServiceSlug, today: Day = todayInColombo()): Promise<ServicePageData | null> {
  const catalog = await loadCatalog()
  const service = catalog.services.find((s) => s.slug === slug)
  if (!service) return null

  const activeDiscounts = catalog.discounts.filter((d) => isActive(d, today))

  const subServices = catalog.subServices
    .filter((s) => s.service === slug && s.visible)
    .map((s) => ({ ...s, pricing: priceFor({ kind: 'subService', ...s }, activeDiscounts, today) }))

  const packages = catalog.packages
    .filter((p) => p.service === slug && p.visible)
    .map((p) => ({
      ...p,
      pricing: priceFor({ kind: 'package', ...p }, activeDiscounts, today),
      savings: packageSavings(p, catalog.subServices, activeDiscounts, today),
      contents: p.items.map((it) => ({
        name: catalog.subServices.find((s) => s.id === it.subServiceId)?.name ?? 'Item',
        quantity: it.quantity,
      })),
    }))

  const used = new Set(
    [...subServices, ...packages].map((x) => x.pricing.discount?.id).filter(Boolean),
  )
  const discounts = activeDiscounts.filter((d) => used.has(d.id))

  return { service, subServices, packages, discounts }
}

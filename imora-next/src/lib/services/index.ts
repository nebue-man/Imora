// Read access to the Service catalog, loaded live from the database (repo.ts).
import { loadCatalog } from './repo.ts'
import { type Package, type Service, type ServiceSlug, type SubService } from './types.ts'

export * from './types.ts'
export { formatLKR, type PriceResult } from './pricing.ts'

import { todayInColombo } from './day.ts'
export { todayInColombo }

export async function getServices(): Promise<Service[]> {
  return (await loadCatalog()).services
}

export interface PackageWithContents extends Package {
  /** The Package's items with names, for "What's inside". */
  contents: { name: string; quantity: number }[]
}

export interface ServicePageData {
  service: Service
  subServices: SubService[]
  packages: PackageWithContents[]
}

export async function getServicePage(slug: ServiceSlug): Promise<ServicePageData | null> {
  const catalog = await loadCatalog()
  const service = catalog.services.find((s) => s.slug === slug)
  if (!service) return null
  return {
    service,
    subServices: catalog.subServices.filter((s) => s.service === slug && s.visible),
    packages: catalog.packages.filter((p) => p.service === slug && p.visible).map((p) => ({
      ...p,
      contents: p.items.map((it) => ({
        name: catalog.subServices.find((s) => s.id === it.subServiceId)?.name ?? 'Item',
        quantity: it.quantity,
      })),
    })),
  }
}

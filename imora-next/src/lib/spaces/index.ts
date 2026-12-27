// The studio's four Spaces (docs/studio-spaces-plan.md). Vocabulary follows /GLOSSARY.md.
import { formatLKR } from '../services/pricing.ts'
import { spaces } from './catalog.ts'
import type { Space, StudioPackage } from './types.ts'

export * from './types.ts'

export const getSpaces = (): Space[] => spaces

export const findSpace = (slug: string): Space | null => spaces.find((s) => s.slug === slug) ?? null

/** The WhatsApp message for asking about a Space, by the hour or as a Studio package. */
export function spaceEnquiry(space: Space, pkg?: StudioPackage): string {
  return [
    `Hi Imora, I'd like to hire the ${space.name}.`,
    ...(pkg
      ? [`Studio package: ${pkg.name}, ${pkg.hours} hours, ${formatLKR(pkg.price)}`]
      : [`Price: ${formatLKR(space.hourlyPrice)} per hour`, 'Hours: ___']),
    'Preferred date and start time: ___',
  ].join('\n')
}

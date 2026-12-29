import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SpacePageView from '@/components/studio/SpacePageView'
import { getSpacePage, isSpaceSlug, SPACE_KIND } from '@/lib/spaces'

// Rendered on every request, so Admin edits and Discounts show up immediately.
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ space: string }> }

async function load(params: Props['params']) {
  const { space } = await params
  return isSpaceSlug(space) ? getSpacePage(space) : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params)
  if (!data) return {}
  const kind = SPACE_KIND[data.space.slug]
  return { title: `${data.space.name}${kind ? `, ${kind}` : ''} — studio hire & prices | Imora`, description: data.space.description }
}

export default async function SpacePage({ params }: Props) {
  const data = await load(params)
  if (!data) notFound()
  return <SpacePageView data={data} />
}

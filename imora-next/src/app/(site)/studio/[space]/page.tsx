import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SpacePageView from '@/components/studio/SpacePageView'
import { findSpace, getSpaces } from '@/lib/spaces'

type Props = { params: Promise<{ space: string }> }

export const generateStaticParams = () => getSpaces().map((s) => ({ space: s.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const space = findSpace((await params).space)
  if (!space) return {}
  return { title: `${space.name} — studio hire & prices | Imora`, description: space.description }
}

export default async function SpacePage({ params }: Props) {
  const space = findSpace((await params).space)
  if (!space) notFound()
  return <SpacePageView space={space} />
}

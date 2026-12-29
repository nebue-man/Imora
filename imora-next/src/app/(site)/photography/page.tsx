import { getServices } from '@/lib/services'
import PhotographyView from './PhotographyView'

// Card names, summaries and photos are edited in the Admin, so read them on each request.
export const dynamic = 'force-dynamic'

export default async function PhotographyPage() {
  const services = (await getServices()).map(({ slug, name, summary, coverImage }) => ({ slug, name, summary, coverImage }))
  return <PhotographyView services={services} />
}

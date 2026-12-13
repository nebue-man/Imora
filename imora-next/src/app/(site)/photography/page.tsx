import { getServices } from '@/lib/services'
import PhotographyView from './PhotographyView'

// Card names and summaries are edited in the Admin, so read them on each request.
export const dynamic = 'force-dynamic'

export default async function PhotographyPage() {
  const services = (await getServices()).map(({ slug, name, summary }) => ({ slug, name, summary }))
  return <PhotographyView services={services} />
}

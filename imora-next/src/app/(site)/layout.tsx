import { LenisProvider } from '@/components/providers/LenisProvider'
import NoiseOverlay from '@/components/ui/NoiseOverlay'
import CustomCursor from '@/components/ui/CustomCursor'
import WaFloat from '@/components/ui/WaFloat'
import { BasketProvider } from '@/components/basket/BasketProvider'
import Basket from '@/components/basket/Basket'

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <LenisProvider>
      <BasketProvider>
        <NoiseOverlay />
        <CustomCursor />
        <WaFloat />
        <Basket />
        {children}
      </BasketProvider>
    </LenisProvider>
  )
}

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Landing } from './components/Landing.tsx'
import { PLAY_PATH, usePathname } from './lib/route.ts'
import { LotteryProvider } from './context/LotteryContext.tsx'
import { TooltipProvider } from './components/ui/tooltip.tsx'
import { WalletProviders, WalletSync } from './wallet/WalletProviders.tsx'
import './index.css'

function Root() {
  const path = usePathname()
  return path.startsWith(PLAY_PATH) ? <App /> : <Landing />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WalletProviders>
      <TooltipProvider delayDuration={200}>
        <LotteryProvider>
          <WalletSync />
          <Root />
        </LotteryProvider>
      </TooltipProvider>
    </WalletProviders>
  </StrictMode>,
)

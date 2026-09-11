import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { LotteryProvider } from './context/LotteryContext.tsx'
import { TooltipProvider } from './components/ui/tooltip.tsx'
import { WalletProviders, WalletSync } from './wallet/WalletProviders.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WalletProviders>
      <TooltipProvider delayDuration={200}>
        <LotteryProvider>
          <WalletSync />
          <App />
        </LotteryProvider>
      </TooltipProvider>
    </WalletProviders>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { pullState } from './sync'

// Fold in the family's cloud progress BEFORE first render, so tickets and
// the report card appear already synced. Offline or no code: instant no-op.
void pullState().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

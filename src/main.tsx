import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'

// Use the saved light/dark choice on every page, including the home and sign-in pages.
document.documentElement.classList.toggle('dark', localStorage.getItem('theme') === 'dark')

// The springy button effects load a moment after the page shows, so they never slow the first paint.
const later = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 200))
later(() => import('./lib/motionFx').then((m) => m.installMotionFx()))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)

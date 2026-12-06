import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { installMotionFx } from './lib/motionFx'

// Use the saved light/dark choice on every page, including the home and sign-in pages.
document.documentElement.classList.toggle('dark', localStorage.getItem('theme') === 'dark')

installMotionFx()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/react'
import './styles/global.css'
import App from './App.jsx'
import ClerkApiBridge from './components/auth/ClerkApiBridge.jsx'

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

if (!clerkPublishableKey) {
  console.warn('[Clerk] VITE_CLERK_PUBLISHABLE_KEY is not configured.')
}

const app = clerkPublishableKey ? (
  <ClerkProvider publishableKey={clerkPublishableKey}>
    <ClerkApiBridge>
      <App />
    </ClerkApiBridge>
  </ClerkProvider>
) : <App />

createRoot(document.getElementById('root')).render(
  <StrictMode>{app}</StrictMode>,
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

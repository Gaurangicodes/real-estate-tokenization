import { RouterProvider } from 'react-router-dom'
import AuthModal from '../components/ui/AuthModal'
import { AppProvider } from './AppContext'
import { useAppContext } from './useAppContext'
import { router } from './routes'

function AppContent() {
  const { statusAnnouncement } = useAppContext()
  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>
      <RouterProvider router={router} />
      <AuthModal />
    </>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  )
}

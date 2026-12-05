import { createBrowserRouter } from 'react-router-dom'
import RootLayout from '../components/layout/RootLayout'
import ExplorePage from '../pages/ExplorePage'
import PropertyPage from '../pages/PropertyPage'
import PortfolioPage from '../pages/PortfolioPage'
import MarketplacePage from '../pages/MarketplacePage'
import IncomePage from '../pages/IncomePage'
import AdminPage from '../pages/AdminPage'

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <ExplorePage /> },
      { path: '/properties/:propertyId', element: <PropertyPage /> },
      { path: '/portfolio', element: <PortfolioPage /> },
      { path: '/marketplace', element: <MarketplacePage /> },
      { path: '/income', element: <IncomePage /> },
      { path: '/admin', element: <AdminPage /> },
    ],
  },
])

import { createContext, useContext } from 'react'
import type { AuthUser } from '../lib/types'

export interface AppContextValue {
  user: AuthUser | null
  authLoading: boolean
  walletAddress: string | null
  walletChainId: number | null
  walletConnecting: boolean
  walletError: string | null
  isWrongNetwork: boolean
  isWalletVerifiedForUser: boolean
  statusAnnouncement: string
  searchQuery: string
  setSearchQuery: (q: string) => void
  authModalOpen: boolean
  setAuthModalOpen: (open: boolean) => void
  announce: (msg: string) => void
  refreshUser: () => Promise<void>
  login: (email: string, password: string) => Promise<AuthUser>
  register: (email: string, password: string, fullName: string) => Promise<AuthUser>
  logout: () => void
  connectWallet: () => Promise<void>
  disconnectWallet: () => void
  verifyWalletWithBackend: () => Promise<void>
  switchNetwork: () => Promise<void>
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useAppContext() {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider')
  }
  return ctx
}

import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, getStoredToken, setStoredToken } from '../lib/api'
import type { AuthTokenResponse, AuthUser } from '../lib/types'
import {
  connectMetaMaskWallet,
  EXPECTED_CHAIN_ID,
  signChallengeMessage,
  switchToExpectedNetwork,
} from '../lib/wallet'
import { AppContext } from './useAppContext'

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(getStoredToken()))
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [walletChainId, setWalletChainId] = useState<number | null>(null)
  const [walletConnecting, setWalletConnecting] = useState(false)
  const [walletError, setWalletError] = useState<string | null>(null)
  const [statusAnnouncement, setStatusAnnouncement] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [authModalOpen, setAuthModalOpen] = useState(false)

  const announce = useCallback((msg: string) => {
    setStatusAnnouncement(msg)
  }, [])

  const refreshUser = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setAuthLoading(false)
      return
    }
    try {
      const me = await api<AuthUser>('/auth/me')
      setUser(me)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setAuthLoading(false)
    }
  }, [])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void refreshUser()
    }, 0)
    return () => window.clearTimeout(id)
  }, [refreshUser])

  useEffect(() => {
    const eth = window.ethereum
    if (!eth?.on) return

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : []
      setWalletAddress(list[0] ?? null)
      announce(list[0] ? 'Wallet account changed' : 'Wallet disconnected')
    }
    const handleChainChanged = (chainHex: unknown) => {
      if (typeof chainHex === 'string') {
        setWalletChainId(parseInt(chainHex, 16))
        announce('Blockchain network changed')
      }
    }

    eth.on('accountsChanged', handleAccountsChanged)
    eth.on('chainChanged', handleChainChanged)
    return () => {
      eth.removeListener?.('accountsChanged', handleAccountsChanged)
      eth.removeListener?.('chainChanged', handleChainChanged)
    }
  }, [announce])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<AuthTokenResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      setStoredToken(res.access_token)
      setUser(res.user)
      setAuthModalOpen(false)
      announce(`Signed in as ${res.user.email}`)
      return res.user
    },
    [announce]
  )

  const register = useCallback(
    async (email: string, password: string, fullName: string) => {
      const res = await api<AuthTokenResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, full_name: fullName }),
      })
      setStoredToken(res.access_token)
      setUser(res.user)
      setAuthModalOpen(false)
      announce(`Registered and signed in as ${res.user.email}`)
      return res.user
    },
    [announce]
  )

  const logout = useCallback(() => {
    setStoredToken(null)
    setUser(null)
    announce('Signed out')
  }, [announce])

  const connectWallet = useCallback(async () => {
    setWalletConnecting(true)
    setWalletError(null)
    try {
      const result = await connectMetaMaskWallet()
      setWalletAddress(result.address)
      setWalletChainId(result.chainId)
      announce(`Connected wallet ${result.address}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect wallet'
      setWalletError(msg)
      announce(msg)
    } finally {
      setWalletConnecting(false)
    }
  }, [announce])

  const disconnectWallet = useCallback(() => {
    setWalletAddress(null)
    setWalletChainId(null)
    setWalletError(null)
    announce('Wallet disconnected from app')
  }, [announce])

  const switchNetwork = useCallback(async () => {
    setWalletError(null)
    try {
      await switchToExpectedNetwork(EXPECTED_CHAIN_ID)
      setWalletChainId(EXPECTED_CHAIN_ID)
      announce(`Switched network to chain ID ${EXPECTED_CHAIN_ID}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to switch network'
      setWalletError(msg)
    }
  }, [announce])

  const verifyWalletWithBackend = useCallback(async () => {
    if (!walletAddress) {
      throw new Error('Connect MetaMask first')
    }
    if (!user) {
      setAuthModalOpen(true)
      throw new Error('Sign in before verifying wallet ownership')
    }
    const chainId = walletChainId ?? EXPECTED_CHAIN_ID
    const nonceRes = await api<{ message: string }>('/wallet/nonce', {
      method: 'POST',
      body: JSON.stringify({ address: walletAddress, chain_id: chainId }),
    })
    const signature = await signChallengeMessage(nonceRes.message)
    await api('/wallet/verify', {
      method: 'POST',
      body: JSON.stringify({
        address: walletAddress,
        signature,
        chain_id: chainId,
      }),
    })
    await refreshUser()
    announce('Wallet ownership verified with signed challenge')
  }, [walletAddress, walletChainId, user, refreshUser, announce])

  const isWrongNetwork =
    walletChainId !== null && walletChainId !== EXPECTED_CHAIN_ID

  const isWalletVerifiedForUser = Boolean(
    user &&
      walletAddress &&
      user.wallets.some(
        (w) =>
          w.address.toLowerCase() === walletAddress.toLowerCase() &&
          Boolean(w.verified_at)
      )
  )

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        walletAddress,
        walletChainId,
        walletConnecting,
        walletError,
        isWrongNetwork,
        isWalletVerifiedForUser,
        statusAnnouncement,
        searchQuery,
        setSearchQuery,
        authModalOpen,
        setAuthModalOpen,
        announce,
        refreshUser,
        login,
        register,
        logout,
        connectWallet,
        disconnectWallet,
        verifyWalletWithBackend,
        switchNetwork,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

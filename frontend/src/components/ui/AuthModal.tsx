import { useState, type FormEvent } from 'react'
import { useAppContext } from '../../app/useAppContext'
import { api } from '../../lib/api'
import Button from './Button'
import Sheet from './Sheet'

export default function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    login,
    register,
    logout,
    refreshUser,
    walletAddress,
    isWalletVerifiedForUser,
    connectWallet,
    verifyWalletWithBackend,
  } = useAppContext()

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(email, password, fullName || 'Demo Investor')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleDemoLogin(demoEmail: string, demoPassword: string) {
    setBusy(true)
    setError(null)
    try {
      await login(demoEmail, demoPassword)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmitMockKyc() {
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await api('/auth/kyc/submit', {
        method: 'POST',
        body: JSON.stringify({
          mock_risk_level: 'LOW',
          notes: 'Submitted from investor account panel (educational demo)',
        }),
      })
      await refreshUser()
      setInfo('Mock KYC submitted. An admin can review it in the Admin panel.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit mock KYC')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyWallet() {
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (!walletAddress) {
        await connectWallet()
      }
      await verifyWalletWithBackend()
      setInfo('Wallet ownership verified with signed challenge.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet verification failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={authModalOpen}
      onClose={() => setAuthModalOpen(false)}
      subtitle="EDUCATIONAL DEMO ACCOUNT"
      title={user ? 'Account & Verification' : mode === 'login' ? 'Sign in to ESTATE / X' : 'Create demo account'}
    >
      {user ? (
        <div className="space-y-5">
          <div className="border border-[#DADBD6] bg-white p-4 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#737A7D]">Name</span>
              <span className="font-medium">{user.full_name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#737A7D]">Email</span>
              <span>{user.email}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#737A7D]">Role</span>
              <span className="font-semibold">{user.role}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#737A7D]">Mock KYC Status</span>
              <span
                className={`font-semibold ${
                  user.kyc_status === 'VERIFIED'
                    ? 'text-[#287D6B]'
                    : user.kyc_status === 'REJECTED'
                    ? 'text-[#B6534B]'
                    : 'text-[#B47B35]'
                }`}
              >
                {user.kyc_status}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#737A7D]">Verified Wallet</span>
              <span className="font-medium">
                {isWalletVerifiedForUser ? 'Verified' : 'Not yet verified'}
              </span>
            </div>
          </div>

          {error && (
            <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
              {error}
            </p>
          )}
          {info && (
            <p className="border border-[#287D6B]/40 bg-[#287D6B]/10 p-3 text-xs text-[#287D6B]">
              {info}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {user.kyc_status !== 'VERIFIED' && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={handleSubmitMockKyc}
              >
                Submit Mock KYC
              </Button>
            )}

            {!isWalletVerifiedForUser && (
              <Button
                type="button"
                disabled={busy}
                onClick={handleVerifyWallet}
              >
                {walletAddress ? 'Sign & Verify Wallet' : 'Connect MetaMask'}
              </Button>
            )}

            <Button
              type="button"
              variant="text"
              onClick={() => {
                logout()
                setAuthModalOpen(false)
              }}
            >
              Sign out
            </Button>
          </div>

          <p className="text-xs leading-5 text-[#737A7D]">
            Prototype notice: Do not upload or submit real KYC identity documents. Mock KYC is simulated for educational workflow testing only.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex gap-2 border-b border-[#DADBD6] pb-3">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`px-3 py-1.5 text-xs font-semibold ${
                mode === 'login'
                  ? 'bg-[#252B2D] text-white'
                  : 'border border-[#DADBD6] bg-white text-[#737A7D]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`px-3 py-1.5 text-xs font-semibold ${
                mode === 'register'
                  ? 'bg-[#252B2D] text-white'
                  : 'border border-[#DADBD6] bg-white text-[#737A7D]'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#737A7D]">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm text-[#242A2C]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#737A7D]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="investor@estatex.demo"
                className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm text-[#242A2C]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#737A7D]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm text-[#242A2C]"
              />
            </div>

            {error && (
              <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy} className="w-full">
              {busy
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign in'
                : 'Create demo account'}
            </Button>
          </form>

          <div className="border-t border-[#DADBD6] pt-4">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#737A7D] uppercase">
              Quick Demo Accounts (Local / Prototype)
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin('investor@estatex.demo', 'DemoInvestor123!')}
                className="border border-[#DADBD6] bg-white p-3 text-left text-xs hover:bg-[#EAE8E1]"
              >
                <span className="block font-semibold text-[#242A2C]">
                  Demo Investor (Verified)
                </span>
                <span className="mt-0.5 block text-[#737A7D]">
                  investor@estatex.demo
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin('admin@estatex.demo', 'DemoAdmin123!')}
                className="border border-[#DADBD6] bg-white p-3 text-left text-xs hover:bg-[#EAE8E1]"
              >
                <span className="block font-semibold text-[#242A2C]">
                  Demo Admin
                </span>
                <span className="mt-0.5 block text-[#737A7D]">
                  admin@estatex.demo
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
  )
}

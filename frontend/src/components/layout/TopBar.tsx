import { useState } from 'react'
import { Check, Copy, LogOut, QrCode, Search, UserCheck, Wallet } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useAppContext } from '../../app/useAppContext'
import {
  EXPECTED_CHAIN_ID,
  EXPECTED_CHAIN_NAME,
  shortenAddress,
} from '../../lib/wallet'

export default function TopBar() {
  const {
    user,
    walletAddress,
    walletChainId,
    walletConnecting,
    isWrongNetwork,
    searchQuery,
    setSearchQuery,
    setAuthModalOpen,
    connectWallet,
    disconnectWallet,
    switchNetwork,
  } = useAppContext()

  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)

  function handleCopyAddress() {
    if (!walletAddress) return
    void navigator.clipboard.writeText(walletAddress)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3 border-b border-[#DADBD6] bg-[#F3F1EB] px-4 py-3 sm:px-7 lg:px-10">
      <div>
        <p className="text-[10px] tracking-[0.16em] text-[#737A7D]">
          EDUCATIONAL PROTOTYPE · TESTNET / LOCAL ONLY
        </p>
        <h2 className="mt-0.5 text-sm font-semibold tracking-wide text-[#252B2D]">
          Real Estate Tokenization Gateway
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative hidden sm:block">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#737A7D]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search properties..."
            aria-label="Search properties"
            className="h-10 w-44 border border-[#DADBD6] bg-white pr-3 pl-8 text-xs text-[#252B2D] placeholder:text-[#929795] lg:w-56"
          />
        </div>

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="inline-flex h-10 items-center gap-2 border border-[#DADBD6] bg-white px-3.5 text-xs font-medium text-[#252B2D] transition-colors hover:bg-[#EAE8E1]"
        >
          <UserCheck className="h-3.5 w-3.5 text-[#8B7355]" aria-hidden="true" />
          <span>{user ? user.full_name.split(' ')[0] : 'Sign in'}</span>
          {user && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-semibold ${
                user.kyc_status === 'VERIFIED'
                  ? 'bg-[#287D6B]/15 text-[#287D6B]'
                  : 'bg-[#B47B35]/15 text-[#B47B35]'
              }`}
            >
              {user.kyc_status}
            </span>
          )}
        </button>

        {walletAddress ? (
          <div className="flex items-center gap-1.5 border border-[#DADBD6] bg-white px-2.5 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                isWrongNetwork ? 'bg-[#B47B35]' : 'bg-[#287D6B]'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono font-medium text-[#252B2D]">
              {shortenAddress(walletAddress)}
            </span>
            <span className="hidden text-[11px] text-[#737A7D] md:inline">
              · {isWrongNetwork ? `Chain ${walletChainId}` : EXPECTED_CHAIN_NAME}
            </span>

            {isWrongNetwork && (
              <button
                type="button"
                onClick={() => void switchNetwork()}
                className="ml-1 bg-[#B47B35] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#95642A]"
              >
                Switch to {EXPECTED_CHAIN_ID}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyAddress}
              aria-label="Copy wallet address"
              title="Copy address"
              className="p-1.5 text-[#737A7D] hover:text-[#252B2D]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#287D6B]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              aria-label="Show wallet QR code"
              title="Wallet QR code"
              className="p-1.5 text-[#737A7D] hover:text-[#252B2D]"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={disconnectWallet}
              aria-label="Disconnect wallet"
              title="Disconnect wallet"
              className="p-1.5 text-[#737A7D] hover:text-[#B6534B]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={walletConnecting}
            onClick={() => void connectWallet()}
            className="inline-flex h-10 items-center gap-2 border border-[#252B2D] bg-[#252B2D] px-4 text-xs font-medium text-white transition-colors hover:bg-[#3B464A] disabled:opacity-60"
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{walletConnecting ? 'Connecting...' : 'Connect wallet'}</span>
          </button>
        )}
      </div>

      {showQr && walletAddress && (
        <div className="absolute top-[74px] right-4 z-40 border border-[#DADBD6] bg-white p-4 shadow-lg sm:right-7 lg:right-10">
          <div className="flex items-center justify-between gap-4 pb-2">
            <p className="text-[11px] font-semibold tracking-wider text-[#737A7D] uppercase">
              Public Wallet Address
            </p>
            <button
              type="button"
              onClick={() => setShowQr(false)}
              className="text-xs text-[#737A7D] hover:text-[#252B2D]"
            >
              Close
            </button>
          </div>
          <div className="flex flex-col items-center gap-2 pt-1">
            <QRCodeSVG value={walletAddress} size={132} />
            <p className="max-w-[180px] break-all text-center font-mono text-[10px] text-[#737A7D]">
              {walletAddress}
            </p>
          </div>
        </div>
      )}
    </header>
  )
}

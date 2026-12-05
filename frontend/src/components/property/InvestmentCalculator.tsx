import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleDot, Minus, Plus, ShieldAlert } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useAppContext } from '../../app/useAppContext'
import { api } from '../../lib/api'
import { formatCurrency } from '../../lib/formatCurrency'
import type { InvestmentIntentItem, PropertyItem, UnitItem } from '../../lib/types'
import { EXPECTED_CHAIN_ID } from '../../lib/wallet'
import Button from '../ui/Button'
import Sheet from '../ui/Sheet'

interface InvestmentCalculatorProps {
  open: boolean
  onClose: () => void
  property: PropertyItem | null
  unit: UnitItem | null
  onConfirmed?: () => void
}

export default function InvestmentCalculator({
  open,
  onClose,
  property,
  unit,
  onConfirmed,
}: InvestmentCalculatorProps) {
  const {
    user,
    walletAddress,
    isWrongNetwork,
    isWalletVerifiedForUser,
    setAuthModalOpen,
    connectWallet,
    verifyWalletWithBackend,
    switchNetwork,
    announce,
  } = useAppContext()

  const [quantity, setQuantity] = useState(5)
  const [intent, setIntent] = useState<InvestmentIntentItem | null>(null)
  const [txHashInput, setTxHashInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [intentKeySeed, setIntentKeySeed] = useState(1)
  const idempotencyKey = `intent-${property?.id ?? 'p'}-${unit?.id ?? 'u'}-${intentKeySeed}`

  if (!property) return null

  const unitPricePaise = unit?.token_price_paise ?? property.token_price_paise
  const maxAvailable = unit?.available_supply ?? property.available_supply
  const safeQuantity = Math.max(1, Math.min(quantity, Math.max(1, maxAvailable)))
  const grossAmountPaise = safeQuantity * unitPricePaise
  const ownershipPercent =
    property.total_supply > 0
      ? (safeQuantity / property.total_supply) * 100
      : 0
  const remainingSupply = Math.max(0, maxAvailable - safeQuantity)

  async function handleCreateIntent() {
    if (!property) return
    if (!user) {
      setAuthModalOpen(true)
      return
    }
    if (!walletAddress) {
      await connectWallet()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await api<InvestmentIntentItem>('/investments/intents', {
        method: 'POST',
        body: JSON.stringify({
          property_id: property.id,
          unit_id: unit?.id ?? null,
          quantity: safeQuantity,
          wallet_address: walletAddress,
          idempotency_key: idempotencyKey,
        }),
      })
      setIntent(created)
      announce(`Investment intent ${created.id} created`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create investment intent')
    } finally {
      setBusy(false)
    }
  }

  async function handleSimulatePayment() {
    if (!intent) return
    setBusy(true)
    setError(null)
    try {
      const updated = await api<InvestmentIntentItem>(
        `/investments/${intent.id}/simulate-payment`,
        {
          method: 'POST',
          body: JSON.stringify({ note: 'Educational prototype simulated payment' }),
        }
      )
      setIntent(updated)
      announce('Demo payment marked as simulated-success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmMint() {
    if (!intent || !txHashInput.trim()) return
    setBusy(true)
    setError(null)
    try {
      const confirmed = await api<InvestmentIntentItem>(
        `/investments/${intent.id}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({ tx_hash: txHashInput.trim() }),
        }
      )
      setIntent(confirmed)
      announce('On-chain mint receipt verified and portfolio updated')
      onConfirmed?.()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Transaction receipt verification failed'
      )
    } finally {
      setBusy(false)
    }
  }

  function resetAndClose() {
    setIntent(null)
    setTxHashInput('')
    setError(null)
    setIntentKeySeed((s) => s + 1)
    onClose()
  }

  const timelineStep = !intent
    ? 1
    : intent.status === 'CREATED'
    ? 2
    : intent.status === 'PENDING_CHAIN' || intent.status === 'PAYMENT_SIMULATED'
    ? 3
    : 4

  return (
    <Sheet
      open={open}
      onClose={resetAndClose}
      subtitle={`${property.name} · TOKEN ID #${property.token_id}`}
      title={unit ? `Invest · ${unit.name}` : `Invest · ${property.name}`}
    >
      <div className="space-y-5">
        {/* Readiness Checklist */}
        <div className="border border-[#DADBD6] bg-white p-4 text-xs space-y-2">
          <p className="font-semibold tracking-wider text-[#737A7D] uppercase">
            Pre-investment Verification
          </p>
          <div className="flex items-center justify-between gap-2">
            <span>1. Demo account & mock KYC</span>
            {user?.kyc_status === 'VERIFIED' ? (
              <span className="font-semibold text-[#287D6B]">VERIFIED</span>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="underline font-semibold text-[#8B7355]"
              >
                {user ? `Status: ${user.kyc_status}` : 'Sign in'}
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>2. MetaMask & signed wallet ownership</span>
            {isWalletVerifiedForUser ? (
              <span className="font-semibold text-[#287D6B]">VERIFIED</span>
            ) : walletAddress ? (
              <button
                type="button"
                onClick={() => void verifyWalletWithBackend().catch((e) => setError(e.message))}
                className="underline font-semibold text-[#8B7355]"
              >
                Sign challenge
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void connectWallet()}
                className="underline font-semibold text-[#8B7355]"
              >
                Connect MetaMask
              </button>
            )}
          </div>
          {isWrongNetwork && (
            <div className="flex items-center justify-between gap-2 text-[#B47B35]">
              <span>Expected chain ID {EXPECTED_CHAIN_ID}</span>
              <button
                type="button"
                onClick={() => void switchNetwork()}
                className="underline font-semibold"
              >
                Switch network
              </button>
            </div>
          )}
        </div>

        {/* Quantity Calculator */}
        {!intent && (
          <div className="border border-[#DADBD6] bg-white p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#242A2C]">
                Token quantity
              </span>
              <div className="flex items-center border border-[#DADBD6]">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-10 w-10 items-center justify-center bg-[#F8F7F3] hover:bg-[#EAE8E1]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxAvailable)}
                  value={safeQuantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Token quantity"
                  className="h-10 w-20 border-x border-[#DADBD6] bg-white text-center text-sm font-semibold"
                />
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(maxAvailable, q + 1))}
                  className="flex h-10 w-10 items-center justify-center bg-[#F8F7F3] hover:bg-[#EAE8E1]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#DADBD6] pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Token unit price</span>
                <span>{formatCurrency(unitPricePaise)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[#242A2C]">
                <span>Total demo cost</span>
                <span>{formatCurrency(grossAmountPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Property token supply share</span>
                <span>{ownershipPercent.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Remaining after purchase</span>
                <span>{remainingSupply.toLocaleString('en-IN')} units</span>
              </div>
            </div>
          </div>
        )}

        {/* Transaction Timeline */}
        <div className="border border-[#DADBD6] bg-white p-4">
          <p className="text-[11px] font-semibold tracking-wider text-[#737A7D] uppercase">
            Investment Timeline
          </p>
          <ol className="mt-3 space-y-2.5 text-xs">
            {[
              { step: 1, label: 'Create server-side investment intent' },
              { step: 2, label: 'Simulate demo payment (non-real)' },
              { step: 3, label: 'Authorize testnet/local ERC-1155 mint & verify receipt' },
              { step: 4, label: 'Confirmed on-chain & indexed in portfolio' },
            ].map((item) => {
              const done = timelineStep > item.step || intent?.status === 'CONFIRMED'
              const active = timelineStep === item.step && intent?.status !== 'CONFIRMED'
              return (
                <li key={item.step} className="flex items-center gap-2.5">
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#287D6B]" />
                  ) : (
                    <CircleDot
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#8B7355]' : 'text-[#C9C5BB]'
                      }`}
                    />
                  )}
                  <span
                    className={
                      done || active
                        ? 'font-medium text-[#242A2C]'
                        : 'text-[#929795]'
                    }
                  >
                    {item.label}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        {/* Active Step Actions */}
        {!intent && (
          <Button
            type="button"
            className="w-full"
            disabled={busy || maxAvailable <= 0}
            onClick={() => void handleCreateIntent()}
          >
            {busy ? 'Creating intent...' : 'Step 1 · Create Investment Intent'}
          </Button>
        )}

        {intent && intent.status === 'CREATED' && (
          <div className="space-y-3 border border-[#DADBD6] bg-white p-4">
            <p className="text-xs text-[#737A7D]">
              Intent <span className="font-mono font-semibold text-[#242A2C]">{intent.id}</span> created for{' '}
              <strong>{intent.quantity}</strong> units ({intent.amount_display}).
            </p>
            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => void handleSimulatePayment()}
            >
              {busy ? 'Simulating...' : 'Step 2 · Simulate Demo Payment'}
            </Button>
          </div>
        )}

        {intent &&
          (intent.status === 'PENDING_CHAIN' ||
            intent.status === 'PAYMENT_SIMULATED') && (
            <div className="space-y-4 border border-[#DADBD6] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-[#287D6B]">
                    Payment Simulated · {intent.payment_reference}
                  </p>
                  <p className="text-[#737A7D]">
                    Payment simulation is separate from token issuance. Next, mint{' '}
                    <strong>{intent.quantity}</strong> units of Token ID{' '}
                    <strong>{intent.token_id}</strong> to{' '}
                    <span className="font-mono">{intent.wallet_address}</span> via the Admin Issuer tab or{' '}
                    <code className="bg-[#F3F1EB] px-1">issue-demo.ts</code>, then paste the transaction hash below.
                  </p>
                </div>
                {intent.payment_reference && (
                  <QRCodeSVG value={intent.payment_reference} size={72} />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#737A7D]">
                  On-chain Mint Transaction Hash
                </label>
                <input
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder="0x..."
                  className="mt-1.5 w-full border border-[#DADBD6] bg-[#F8F7F3] px-3 py-2 font-mono text-xs"
                />
              </div>

              <Button
                type="button"
                className="w-full"
                disabled={busy || !txHashInput.trim()}
                onClick={() => void handleConfirmMint()}
              >
                {busy ? 'Verifying receipt...' : 'Step 3 · Verify Mint Receipt'}
              </Button>
            </div>
          )}

        {intent && intent.status === 'CONFIRMED' && (
          <div className="space-y-4 border border-[#287D6B]/40 bg-[#287D6B]/10 p-4 text-xs">
            <p className="font-semibold text-[#287D6B]">
              Confirmed on-chain! {intent.quantity} property investment tokens verified.
            </p>
            <p className="break-all font-mono text-[#242A2C]">
              Tx: {intent.tx_hash}
            </p>
            <div className="flex gap-3">
              <Link
                to="/portfolio"
                onClick={resetAndClose}
                className="inline-flex min-h-[40px] items-center justify-center bg-[#252B2D] px-4 text-xs font-medium text-white hover:bg-[#3B464A]"
              >
                View Portfolio
              </Link>
              <Button type="button" variant="secondary" onClick={resetAndClose}>
                Done
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
            {error}
          </p>
        )}

        <div className="flex items-start gap-2 border-t border-[#DADBD6] pt-3 text-[11px] leading-5 text-[#737A7D]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B47B35]" />
          <p>
            Educational prototype disclaimer: Fictional assets, simulated payments, and non-guaranteed demo yields. No real funds or regulated securities offering.
          </p>
        </div>
      </div>
    </Sheet>
  )
}

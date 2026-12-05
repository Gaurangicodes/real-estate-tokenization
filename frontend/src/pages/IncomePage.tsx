import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppContext } from '../app/useAppContext'
import Button from '../components/ui/Button'
import Sheet from '../components/ui/Sheet'
import Skeleton from '../components/ui/Skeleton'
import StatCard from '../components/ui/StatCard'
import { api } from '../lib/api'
import type { DistributionItem, DistributionProof } from '../lib/types'
import {
  DIVIDEND_CONTRACT_ADDRESS,
  submitDividendClaimTx,
} from '../lib/wallet'

const DEMO_MONTHLY_SERIES = [
  { month: 'Jul (Demo)', payoutInr: 1200 },
  { month: 'Aug (Demo)', payoutInr: 1350 },
  { month: 'Sep (Demo)', payoutInr: 1420 },
  { month: 'Oct (Demo)', payoutInr: 1500 },
  { month: 'Nov (Demo)', payoutInr: 1480 },
  { month: 'Dec (Demo)', payoutInr: 1620 },
]

export default function IncomePage() {
  const { user, walletAddress, setAuthModalOpen, connectWallet, announce } =
    useAppContext()

  const [distributions, setDistributions] = useState<DistributionItem[]>([])
  const [activeProof, setActiveProof] = useState<DistributionProof | null>(null)
  const [manualTxHash, setManualTxHash] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadDistributions = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const list = await api<DistributionItem[]>('/distributions')
      setDistributions(list)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load distributions'
      )
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDistributions()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadDistributions])

  async function handleInspectProof(distId: string) {
    setBusy(true)
    setError(null)
    try {
      const proof = await api<DistributionProof>(
        `/distributions/${distId}/proof`
      )
      setActiveProof(proof)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No claim proof available')
    } finally {
      setBusy(false)
    }
  }

  async function handleClaim(useMetaMask: boolean) {
    if (!activeProof) return
    if (!walletAddress && !activeProof.wallet_address) {
      await connectWallet()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const targetWallet = walletAddress || activeProof.wallet_address
      let txHash = manualTxHash.trim()
      if (useMetaMask) {
        const contractAddr =
          activeProof.contract_address || DIVIDEND_CONTRACT_ADDRESS
        if (!contractAddr) {
          throw new Error(
            'Configure VITE_DIVIDEND_CONTRACT_ADDRESS or paste a verified claim tx hash.'
          )
        }
        txHash = await submitDividendClaimTx(
          contractAddr,
          activeProof.onchain_distribution_id,
          activeProof.amount_paise,
          activeProof.proof
        )
      }
      await api(`/distributions/${activeProof.distribution_id}/claims/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          tx_hash: txHash,
          wallet_address: targetWallet,
        }),
      })
      setActiveProof(null)
      setManualTxHash('')
      await loadDistributions()
      announce('Demo rental distribution claimed and verified')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim verification failed')
    } finally {
      setBusy(false)
    }
  }

  if (!user) {
    return (
      <section className="border border-[#DADBD6] bg-white p-8">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
          INCOME CENTRE
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#252B2D]">
          Sign in to view simulated rental distributions
        </h1>
        <p className="mt-2 max-w-lg text-sm text-[#737A7D]">
          Inspect snapshot-based Merkle allocations and claim simulated test-token payouts once per distribution.
        </p>
        <Button
          type="button"
          className="mt-5"
          onClick={() => setAuthModalOpen(true)}
        >
          Sign in / Use Demo Account
        </Button>
      </section>
    )
  }

  const eligibleTotalPaise = distributions.reduce(
    (sum, d) => sum + (d.eligible_amount_paise || 0),
    0
  )
  const claimedCount = distributions.filter(
    (d) => d.claim_status === 'CLAIMED'
  ).length

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#737A7D]">
            MERKLE DIVIDEND PROOFS
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
            Demo Income Centre
          </h1>
          <p className="mt-1 text-sm text-[#737A7D]">
            Simulated snapshot distributions only. Not real rental proceeds or guaranteed returns.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          onClick={() => void loadDistributions()}
          className="gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </Button>
      </div>

      {error && (
        <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Published Distributions"
          value={String(distributions.length)}
          sublabel="Merkle-root snapshots"
        />
        <StatCard
          label="Your Total Eligible"
          value={`₹${(eligibleTotalPaise / 100).toLocaleString('en-IN')}`}
          sublabel="Pro-rata floor allocation"
        />
        <StatCard
          label="Claims Completed"
          value={String(claimedCount)}
          sublabel="Prevented from duplicate claim on-chain"
          accent="positive"
        />
      </div>

      {/* Distributions list */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <h2 className="text-lg font-semibold text-[#252B2D]">
          Distribution Snapshots
        </h2>

        {loading ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : distributions.length > 0 ? (
          <div className="mt-4 space-y-3">
            {distributions.map((dist) => (
              <div
                key={dist.id}
                className="flex flex-wrap items-center justify-between gap-4 border border-[#DADBD6] p-4"
              >
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold tracking-wider text-[#737A7D] uppercase">
                    {dist.property_name} · Snapshot Block #{dist.snapshot_block}
                  </p>
                  <h3 className="text-base font-semibold text-[#252B2D]">
                    {dist.title}
                  </h3>
                  <p className="font-mono text-[11px] text-[#737A7D]">
                    Root: {dist.merkle_root.slice(0, 18)}...
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-right text-xs">
                    <span className="block text-[#737A7D]">Your Allocation</span>
                    <span className="text-base font-semibold text-[#242A2C]">
                      {dist.eligible_amount_paise !== null
                        ? `₹${(dist.eligible_amount_paise / 100).toLocaleString('en-IN')}`
                        : 'Not eligible'}
                    </span>
                  </div>

                  {dist.claim_status === 'CLAIMED' ? (
                    <span className="inline-flex items-center gap-1.5 border border-[#287D6B]/30 bg-[#287D6B]/10 px-3 py-2 text-xs font-semibold text-[#287D6B]">
                      <CheckCircle2 className="h-4 w-4" />
                      CLAIMED
                    </span>
                  ) : dist.claim_status === 'ELIGIBLE' ? (
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleInspectProof(dist.id)}
                    >
                      View Proof & Claim
                    </Button>
                  ) : (
                    <span className="text-xs text-[#929795]">
                      No holdings at snapshot
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#737A7D]">
            No demo distributions have been published by the admin yet.
          </p>
        )}
      </div>

      {/* Illustrative Monthly Series */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
          SAMPLE DEMO SERIES (ILLUSTRATIVE ONLY — NOT HISTORICAL MARKET DATA)
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#252B2D]">
          Simulated Monthly Rental Trend
        </h2>
        <div className="mt-4 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={DEMO_MONTHLY_SERIES}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DC" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#737A7D' }} />
              <YAxis tick={{ fontSize: 11, fill: '#737A7D' }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="payoutInr"
                name="Sample Demo Payout (INR)"
                stroke="#8B7355"
                fill="#D9CBB7"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Claim Modal */}
      <Sheet
        open={Boolean(activeProof)}
        onClose={() => setActiveProof(null)}
        subtitle="MERKLE PROOF VERIFICATION"
        title="Claim Simulated Distribution"
      >
        {activeProof && (
          <div className="space-y-4 text-xs">
            <div className="border border-[#DADBD6] bg-white p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Eligible units at snapshot</span>
                <span className="font-semibold">{activeProof.eligible_units}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Claimable demo payout</span>
                <span className="font-semibold text-[#287D6B]">
                  {activeProof.amount_display}
                </span>
              </div>
              <div>
                <span className="block text-[#737A7D]">Merkle proof hashes</span>
                <pre className="mt-1 max-h-28 overflow-auto bg-[#F8F7F3] p-2 font-mono text-[11px]">
                  {JSON.stringify(activeProof.proof, null, 2)}
                </pre>
              </div>
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => void handleClaim(true)}
            >
              Submit Claim Transaction in MetaMask
            </Button>

            <div className="border-t border-[#DADBD6] pt-3 space-y-2">
              <label className="block font-medium text-[#737A7D]">
                Or paste verified claim tx hash
              </label>
              <input
                type="text"
                value={manualTxHash}
                onChange={(e) => setManualTxHash(e.target.value)}
                placeholder="0x..."
                className="w-full border border-[#DADBD6] bg-white px-3 py-2 font-mono"
              />
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={busy || !manualTxHash.trim()}
                onClick={() => void handleClaim(false)}
              >
                Confirm Claim Receipt
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  )
}

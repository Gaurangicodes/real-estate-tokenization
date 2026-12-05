import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, RefreshCw } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAppContext } from '../app/useAppContext'
import Button from '../components/ui/Button'
import Skeleton from '../components/ui/Skeleton'
import StatCard from '../components/ui/StatCard'
import { api } from '../lib/api'
import { formatCurrency } from '../lib/formatCurrency'
import type { PortfolioSummary, TransactionItem } from '../lib/types'
import { readPropertyTokenBalance, shortenAddress } from '../lib/wallet'

export default function PortfolioPage() {
  const { user, walletAddress, setAuthModalOpen } = useAppContext()
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null)
  const [transactions, setTransactions] = useState<TransactionItem[]>([])
  const [chainBalances, setChainBalances] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadPortfolio = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const [port, txPage] = await Promise.all([
        api<PortfolioSummary>('/portfolio'),
        api<{ items: TransactionItem[] }>('/transactions?page=1&page_size=20'),
      ])
      setPortfolio(port)
      setTransactions(txPage.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portfolio')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadPortfolio()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadPortfolio])

  async function handleVerifyOnChain(propertyId: string, tokenId: string, holderWallet: string) {
    try {
      const bal = await readPropertyTokenBalance(
        walletAddress || holderWallet,
        tokenId
      )
      setChainBalances((prev) => ({ ...prev, [propertyId]: bal }))
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to read on-chain balance from MetaMask'
      )
    }
  }

  if (!user) {
    return (
      <section className="border border-[#DADBD6] bg-white p-8">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
          PORTFOLIO & CAP-TABLE SHARE
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#252B2D]">
          Sign in to view your demo portfolio
        </h1>
        <p className="mt-2 max-w-lg text-sm text-[#737A7D]">
          Your portfolio combines server-indexed on-chain ERC-1155 holdings, realized demo dividend claims, and verified transaction receipts.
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

  if (loading && !portfolio) {
    return (
      <section className="space-y-5">
        <Skeleton className="h-10 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72 w-full" />
      </section>
    )
  }

  const chartData =
    portfolio?.holdings.map((h) => ({
      name: h.property_name,
      valueInr: Math.round(h.illustrative_value_paise / 100),
      tokens: h.token_balance,
    })) ?? []

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#737A7D]">
            HOLDINGS & RECONCILIATION
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
            Investor Portfolio
          </h1>
          <p className="mt-1 text-xs text-[#737A7D]">
            {portfolio?.valuation_source} · Updated{' '}
            {portfolio
              ? new Date(portfolio.valuation_timestamp).toLocaleString('en-IN')
              : '—'}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          onClick={() => void loadPortfolio()}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Demo Invested"
          value={portfolio?.total_invested_display ?? '₹0'}
          sublabel="Cost basis across confirmed mints & buys"
        />
        <StatCard
          label="Total Property Units"
          value={(portfolio?.total_tokens_held ?? 0).toLocaleString('en-IN')}
          sublabel="ERC-1155 demo tokens held"
        />
        <StatCard
          label="Illustrative Current Value"
          value={portfolio?.illustrative_current_value_display ?? '₹0'}
          sublabel={`Unrealized: ${formatCurrency(portfolio?.unrealized_gain_paise ?? 0)}`}
        />
        <StatCard
          label="Realized Demo Income"
          value={portfolio?.realized_income_display ?? '₹0'}
          sublabel="Confirmed Merkle dividend claims"
          accent="positive"
        />
      </div>

      {/* Allocation Chart */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
              ALLOCATION BY PROPERTY (DEMO DATA)
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#252B2D]">
              Illustrative Portfolio Breakdown
            </h2>
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DC" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#737A7D' }} />
                <YAxis tick={{ fontSize: 12, fill: '#737A7D' }} />
                <Tooltip />
                <Bar
                  dataKey="valueInr"
                  name="Illustrative Value (INR)"
                  fill="#8B7355"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="mt-4 border border-dashed border-[#DADBD6] p-8 text-center">
            <p className="text-sm text-[#737A7D]">
              You do not hold any confirmed demo property tokens yet.
            </p>
            <Link
              to="/"
              className="mt-3 inline-block bg-[#252B2D] px-4 py-2 text-xs font-medium text-white"
            >
              Explore Fictional Properties
            </Link>
          </div>
        )}
      </div>

      {/* Holdings Table */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <h2 className="text-lg font-semibold text-[#252B2D]">
          Confirmed Token Holdings
        </h2>

        {portfolio && portfolio.holdings.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DADBD6] text-[11px] font-semibold tracking-wider text-[#737A7D] uppercase">
                  <th className="py-3 pr-4">Property</th>
                  <th className="py-3 pr-4">Token ID</th>
                  <th className="py-3 pr-4">Indexed Units</th>
                  <th className="py-3 pr-4">Supply Share</th>
                  <th className="py-3 pr-4">Illustrative Value</th>
                  <th className="py-3">Chain Check</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.holdings.map((h) => (
                  <tr key={h.property_id} className="border-b border-[#ECEAE4]">
                    <td className="py-3.5 pr-4 font-medium">
                      <Link
                        to={`/properties/${h.property_slug}`}
                        className="underline hover:text-[#8B7355]"
                      >
                        {h.property_name}
                      </Link>
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs">#{h.token_id}</td>
                    <td className="py-3.5 pr-4">
                      {h.token_balance.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 pr-4">{h.ownership_percent.toFixed(2)}%</td>
                    <td className="py-3.5 pr-4 font-semibold">
                      {h.illustrative_value_display}
                    </td>
                    <td className="py-3.5 text-xs">
                      {chainBalances[h.property_id] !== undefined ? (
                        <span className="font-semibold text-[#287D6B]">
                          On-chain: {chainBalances[h.property_id]}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void handleVerifyOnChain(
                              h.property_id,
                              h.token_id,
                              h.wallet_address
                            )
                          }
                          className="border border-[#DADBD6] px-2.5 py-1 hover:bg-[#EAE8E1]"
                        >
                          Read balanceOf
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#737A7D]">
            No indexed holdings found.
          </p>
        )}
      </div>

      {/* Transaction Activity */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <h2 className="text-lg font-semibold text-[#252B2D]">
          Verified Transaction Activity
        </h2>
        {transactions.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DADBD6] font-semibold tracking-wider text-[#737A7D] uppercase">
                  <th className="py-3 pr-4">Type</th>
                  <th className="py-3 pr-4">Quantity</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Tx Hash</th>
                  <th className="py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-b border-[#ECEAE4]">
                    <td className="py-3 pr-4 font-semibold">{tx.tx_type}</td>
                    <td className="py-3 pr-4">{tx.token_quantity ?? '—'}</td>
                    <td className="py-3 pr-4">{tx.amount_display ?? '—'}</td>
                    <td className="py-3 pr-4 text-[#287D6B]">{tx.status}</td>
                    <td className="py-3 pr-4 font-mono">
                      {tx.tx_hash ? (
                        tx.explorer_url ? (
                          <a
                            href={tx.explorer_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 underline"
                          >
                            {shortenAddress(tx.tx_hash)}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          shortenAddress(tx.tx_hash)
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 text-[#737A7D]">
                      {new Date(tx.created_at).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#737A7D]">
            No confirmed blockchain transactions recorded yet.
          </p>
        )}
      </div>
    </section>
  )
}

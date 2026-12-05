import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Plus, RefreshCw } from 'lucide-react'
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
import Sheet from '../components/ui/Sheet'
import Skeleton from '../components/ui/Skeleton'
import { api } from '../lib/api'
import { formatCurrency } from '../lib/formatCurrency'
import type { ListingItem, PortfolioSummary } from '../lib/types'
import {
  DEMO_TOKEN_ADDRESS,
  MARKETPLACE_CONTRACT_ADDRESS,
  PROPERTY_TOKEN_ADDRESS,
  shortenAddress,
  submitBuyMarketplaceListingTx,
  submitCreateMarketplaceListingTx,
} from '../lib/wallet'

export default function MarketplacePage() {
  const { user, walletAddress, setAuthModalOpen, connectWallet, announce } =
    useAppContext()

  const [listings, setListings] = useState<ListingItem[]>([])
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'SOLD' | 'CANCELLED'>('ACTIVE')
  const [holdings, setHoldings] = useState<PortfolioSummary['holdings']>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [listQty, setListQty] = useState(1)
  const [priceInr, setPriceInr] = useState(1050)
  const [draftListing, setDraftListing] = useState<ListingItem | null>(null)
  const [manualTxHash, setManualTxHash] = useState('')

  const [buyListing, setBuyListing] = useState<ListingItem | null>(null)
  const [buyQty, setBuyQty] = useState(1)
  const [buyTxHash, setBuyTxHash] = useState('')
  const [busy, setBusy] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api<{ items: ListingItem[] }>(
        `/marketplace/listings?status_filter=${statusFilter}&include_drafts_for_user=${
          user ? 'true' : 'false'
        }`
      )
      setListings(res.items)
      if (user) {
        const port = await api<PortfolioSummary>('/portfolio')
        setHoldings(port.holdings)
        if (port.holdings.length > 0 && !selectedPropertyId) {
          setSelectedPropertyId(port.holdings[0].property_id)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load listings')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, user, selectedPropertyId])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadData])

  async function handleCreateDraft(e: FormEvent) {
    e.preventDefault()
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
      const draft = await api<ListingItem>('/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          property_id: selectedPropertyId,
          quantity: listQty,
          price_per_token_paise: Math.round(priceInr * 100),
          wallet_address: walletAddress,
        }),
      })
      setDraftListing(draft)
      announce('Draft listing created. Escrow tokens on-chain to activate.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create listing')
    } finally {
      setBusy(false)
    }
  }

  async function handleEscrowAndActivate(useMetaMask: boolean) {
    if (!draftListing) return
    setBusy(true)
    setError(null)
    try {
      let txHash = manualTxHash.trim()
      if (useMetaMask) {
        if (!PROPERTY_TOKEN_ADDRESS || !MARKETPLACE_CONTRACT_ADDRESS) {
          throw new Error(
            'Configure VITE_PROPERTY_TOKEN_ADDRESS and VITE_MARKETPLACE_CONTRACT_ADDRESS first, or paste an escrow tx hash.'
          )
        }
        txHash = await submitCreateMarketplaceListingTx(
          PROPERTY_TOKEN_ADDRESS,
          MARKETPLACE_CONTRACT_ADDRESS,
          draftListing.token_id,
          draftListing.quantity,
          draftListing.price_per_token_paise
        )
      }
      await api<ListingItem>(`/marketplace/listings/${draftListing.id}/activate`, {
        method: 'POST',
        body: JSON.stringify({ tx_hash: txHash }),
      })
      setDraftListing(null)
      setManualTxHash('')
      setCreateOpen(false)
      await loadData()
      announce('Marketplace listing verified and activated')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate listing')
    } finally {
      setBusy(false)
    }
  }

  async function handleExecuteBuy(useMetaMask: boolean) {
    if (!buyListing) return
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
      const totalPaise = buyQty * buyListing.price_per_token_paise
      let txHash = buyTxHash.trim()
      if (useMetaMask) {
        if (!DEMO_TOKEN_ADDRESS || !MARKETPLACE_CONTRACT_ADDRESS) {
          throw new Error(
            'Configure VITE_DEMO_TOKEN_ADDRESS and VITE_MARKETPLACE_CONTRACT_ADDRESS, or paste a verified tx hash.'
          )
        }
        txHash = await submitBuyMarketplaceListingTx(
          DEMO_TOKEN_ADDRESS,
          MARKETPLACE_CONTRACT_ADDRESS,
          buyListing.onchain_listing_id ?? 1,
          buyQty,
          totalPaise
        )
      }
      await api<ListingItem>(`/marketplace/listings/${buyListing.id}/buy`, {
        method: 'POST',
        body: JSON.stringify({
          quantity: buyQty,
          wallet_address: walletAddress,
          tx_hash: txHash,
        }),
      })
      setBuyListing(null)
      setBuyTxHash('')
      await loadData()
      announce('Demo marketplace purchase verified on-chain')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete purchase')
    } finally {
      setBusy(false)
    }
  }

  async function handleCancelListing(listingId: string) {
    setBusy(true)
    setError(null)
    try {
      await api(`/marketplace/listings/${listingId}/cancel`, { method: 'POST' })
      await loadData()
      announce('Listing cancelled')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel listing')
    } finally {
      setBusy(false)
    }
  }

  const chartData = listings
    .filter((l) => l.status === 'ACTIVE' || l.status === 'PARTIAL')
    .map((l) => ({
      name: `${l.property_name.split(' ')[0]} #${l.token_id}`,
      askingInr: Math.round(l.price_per_token_paise / 100),
      units: l.remaining_quantity,
    }))

  return (
    <section className="space-y-6">
      {/* Simulated marketplace warning */}
      <div className="flex items-start gap-3 border border-[#B47B35]/40 bg-[#B47B35]/10 p-4 text-xs text-[#242A2C]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B47B35]" />
        <p>
          <strong>Simulated Marketplace Notice:</strong> Fixed-price peer-to-peer demo listings only. This is an educational testnet prototype and not a regulated exchange or automated market maker.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#737A7D]">
            SECONDARY TRANSFERS
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
            Fixed-Price Marketplace
          </h1>
          <p className="mt-1 text-sm text-[#737A7D]">
            Listings become active only after on-chain escrow approval is verified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadData()}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (!user) {
                setAuthModalOpen(true)
                return
              }
              setCreateOpen(true)
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>Create Listing</span>
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['ACTIVE', 'SOLD', 'CANCELLED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[40px] border px-4 text-xs font-semibold ${
              statusFilter === st
                ? 'border-[#252B2D] bg-[#252B2D] text-white'
                : 'border-[#DADBD6] bg-white text-[#737A7D]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {error && (
        <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : listings.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {listings.map((item) => {
            const isOwn = user?.id === item.seller_id
            return (
              <div key={item.id} className="border border-[#DADBD6] bg-white p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[#737A7D] uppercase">
                      TOKEN ID #{item.token_id}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#252B2D]">
                      {item.property_name}
                    </h3>
                  </div>
                  <span
                    className={`border px-2.5 py-0.5 text-[10px] font-semibold ${
                      item.status === 'ACTIVE' || item.status === 'PARTIAL'
                        ? 'border-[#287D6B]/30 bg-[#287D6B]/10 text-[#287D6B]'
                        : 'border-[#DADBD6] bg-[#ECEAE4] text-[#737A7D]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#737A7D]">Seller</span>
                    <span className="font-mono text-xs">
                      {shortenAddress(item.seller_wallet)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#737A7D]">Remaining units</span>
                    <span className="font-semibold">
                      {item.remaining_quantity} / {item.quantity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#737A7D]">Demo price per token</span>
                    <span>{item.price_per_token_display}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#ECEAE4] pt-2 font-semibold">
                    <span>Total remaining</span>
                    <span>{item.total_remaining_display}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(item.status === 'ACTIVE' || item.status === 'PARTIAL') &&
                    !isOwn && (
                      <Button
                        type="button"
                        className="flex-1"
                        onClick={() => {
                          setBuyListing(item)
                          setBuyQty(item.remaining_quantity)
                        }}
                      >
                        Buy Units
                      </Button>
                    )}
                  {isOwn &&
                    item.status === 'DRAFT' && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => {
                          setDraftListing(item)
                          setCreateOpen(true)
                        }}
                      >
                        Verify Escrow Tx
                      </Button>
                    )}
                  {isOwn &&
                    (item.status === 'DRAFT' ||
                      item.status === 'ACTIVE' ||
                      item.status === 'PARTIAL') && (
                      <Button
                        type="button"
                        variant="text"
                        disabled={busy}
                        onClick={() => void handleCancelListing(item.id)}
                      >
                        Cancel
                      </Button>
                    )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="border border-dashed border-[#DADBD6] bg-white p-8 text-center text-sm text-[#737A7D]">
          No {statusFilter.toLowerCase()} listings at this time.
        </div>
      )}

      {/* Marketplace Volume Chart */}
      <div className="border border-[#DADBD6] bg-white p-6">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
          ACTIVE ASKING PRICES (DEMO DATA)
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#252B2D]">
          Secondary Listing Snapshot
        </h2>
        {chartData.length > 0 ? (
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DC" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#737A7D' }} />
                <YAxis tick={{ fontSize: 12, fill: '#737A7D' }} />
                <Tooltip />
                <Bar dataKey="askingInr" name="Ask Price (INR)" fill="#8B7355" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#737A7D]">
            Create an active listing to display secondary marketplace depth.
          </p>
        )}
      </div>

      {/* Create Listing Sheet */}
      <Sheet
        open={createOpen}
        onClose={() => {
          setCreateOpen(false)
          setDraftListing(null)
        }}
        subtitle="FIXED-PRICE ESCROW LISTING"
        title={draftListing ? 'Step 2 · Verify On-Chain Escrow' : 'Step 1 · Create Draft Listing'}
      >
        {!draftListing ? (
          <form onSubmit={handleCreateDraft} className="space-y-4">
            {holdings.length === 0 ? (
              <p className="border border-[#B47B35]/40 bg-[#B47B35]/10 p-3 text-xs">
                You need confirmed property tokens in your portfolio before creating a listing.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#737A7D]">
                    Property holding
                  </label>
                  <select
                    value={selectedPropertyId}
                    onChange={(e) => setSelectedPropertyId(e.target.value)}
                    className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm"
                  >
                    {holdings.map((h) => (
                      <option key={h.property_id} value={h.property_id}>
                        {h.property_name} (Balance: {h.token_balance})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#737A7D]">
                    Quantity to list
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={listQty}
                    onChange={(e) => setListQty(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#737A7D]">
                    Asking price per token (INR)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={priceInr}
                    onChange={(e) => setPriceInr(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-full border border-[#DADBD6] bg-white px-3 py-2.5 text-sm"
                  />
                </div>

                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? 'Creating draft...' : 'Create Draft Listing'}
                </Button>
              </>
            )}
          </form>
        ) : (
          <div className="space-y-4 text-xs">
            <p className="text-[#737A7D]">
              Draft listing <span className="font-mono font-semibold">{draftListing.id}</span> for{' '}
              <strong>{draftListing.quantity}</strong> units at{' '}
              <strong>{draftListing.price_per_token_display}</strong> each.
            </p>
            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => void handleEscrowAndActivate(true)}
            >
              Approve & Create Escrow Listing in MetaMask
            </Button>
            <div className="border-t border-[#DADBD6] pt-3 space-y-2">
              <label className="block font-medium text-[#737A7D]">
                Or paste verified escrow tx hash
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
                onClick={() => void handleEscrowAndActivate(false)}
              >
                Verify Escrow Receipt
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      {/* Buy Listing Sheet */}
      <Sheet
        open={Boolean(buyListing)}
        onClose={() => setBuyListing(null)}
        subtitle="FIXED-PRICE PURCHASE"
        title={buyListing ? `Buy ${buyListing.property_name}` : 'Buy Units'}
      >
        {buyListing && (
          <div className="space-y-4 text-sm">
            <div className="border border-[#DADBD6] bg-white p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Seller</span>
                <span className="font-mono text-xs">
                  {shortenAddress(buyListing.seller_wallet)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737A7D]">Unit price</span>
                <span>{buyListing.price_per_token_display}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#737A7D]">Quantity</span>
                <input
                  type="number"
                  min={1}
                  max={buyListing.remaining_quantity}
                  value={buyQty}
                  onChange={(e) =>
                    setBuyQty(
                      Math.max(
                        1,
                        Math.min(
                          buyListing.remaining_quantity,
                          Number(e.target.value) || 1
                        )
                      )
                    )
                  }
                  className="w-24 border border-[#DADBD6] bg-[#F8F7F3] px-2 py-1 text-right"
                />
              </div>
              <div className="flex justify-between border-t border-[#DADBD6] pt-2 font-semibold">
                <span>Total cost</span>
                <span>
                  {formatCurrency(buyQty * buyListing.price_per_token_paise)}
                </span>
              </div>
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => void handleExecuteBuy(true)}
            >
              Confirm Purchase in MetaMask
            </Button>

            <div className="border-t border-[#DADBD6] pt-3 space-y-2 text-xs">
              <label className="block font-medium text-[#737A7D]">
                Or paste verified fill tx hash
              </label>
              <input
                type="text"
                value={buyTxHash}
                onChange={(e) => setBuyTxHash(e.target.value)}
                placeholder="0x..."
                className="w-full border border-[#DADBD6] bg-white px-3 py-2 font-mono"
              />
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={busy || !buyTxHash.trim()}
                onClick={() => void handleExecuteBuy(false)}
              >
                Verify Purchase Receipt
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  )
}

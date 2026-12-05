import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BrowserProvider, Contract } from 'ethers'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAppContext } from '../app/useAppContext'
import Button from '../components/ui/Button'
import StatCard from '../components/ui/StatCard'
import { api } from '../lib/api'
import { formatCurrency } from '../lib/formatCurrency'
import type {
  CapTableResponse,
  DistributionItem,
  InvestmentIntentItem,
  KycRecordItem,
  PropertyItem,
} from '../lib/types'
import {
  DEMO_TOKEN_ADDRESS,
  DIVIDEND_CONTRACT_ADDRESS,
  PROPERTY_TOKEN_ADDRESS,
  shortenAddress,
} from '../lib/wallet'

type AdminTab = 'kyc' | 'intents' | 'properties' | 'distributions'

export default function AdminPage() {
  const { user, walletAddress, setAuthModalOpen, connectWallet, announce } =
    useAppContext()

  const [tab, setTab] = useState<AdminTab>('kyc')
  const [kycRecords, setKycRecords] = useState<KycRecordItem[]>([])
  const [intents, setIntents] = useState<InvestmentIntentItem[]>([])
  const [properties, setProperties] = useState<PropertyItem[]>([])
  const [selectedPropId, setSelectedPropId] = useState('')
  const [capTable, setCapTable] = useState<CapTableResponse | null>(null)
  const [lastDist, setLastDist] = useState<DistributionItem | null>(null)

  const [newPropSlug, setNewPropSlug] = useState('')
  const [newPropName, setNewPropName] = useState('')
  const [newPropCity, setNewPropCity] = useState('Pune')
  const [newPropTokenId, setNewPropTokenId] = useState('3')
  const [newPropSupply, setNewPropSupply] = useState(10000)
  const [newPropPriceInr, setNewPropPriceInr] = useState(1000)

  const [distTitle, setDistTitle] = useState('Q4 Demo Rental Payout')
  const [distSnapshotBlock, setDistSnapshotBlock] = useState(1)
  const [distAmountInr, setDistAmountInr] = useState(25000)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const isAdmin = user?.role === 'ADMIN'

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return
    setError(null)
    try {
      const [kycData, intentData, propData] = await Promise.all([
        api<KycRecordItem[]>('/admin/kyc'),
        api<InvestmentIntentItem[]>('/admin/intents'),
        api<PropertyItem[]>('/properties'),
      ])
      setKycRecords(kycData)
      setIntents(intentData)
      setProperties(propData)
      if (propData.length > 0 && !selectedPropId) {
        setSelectedPropId(propData[0].id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data')
    }
  }, [isAdmin, selectedPropId])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAdminData()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadAdminData])

  useEffect(() => {
    if (!isAdmin || !selectedPropId) return
    void api<CapTableResponse>(`/admin/cap-table/${selectedPropId}`)
      .then(setCapTable)
      .catch(() => setCapTable(null))
  }, [isAdmin, selectedPropId])

  async function handleReviewKyc(kycId: string, status: 'VERIFIED' | 'REJECTED') {
    setBusy(true)
    setError(null)
    try {
      await api(`/admin/kyc/${kycId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      })
      await loadAdminData()
      announce(`KYC marked ${status}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'KYC review failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleAdminMintAndConfirm(intent: InvestmentIntentItem) {
    if (!window.ethereum) {
      setError('MetaMask is required to sign the issuer mint transaction')
      return
    }
    if (!walletAddress) {
      await connectWallet()
      return
    }
    const contractAddr = intent.contract_address || PROPERTY_TOKEN_ADDRESS
    if (!contractAddr) {
      setError('Configure PROPERTY_TOKEN_ADDRESS before minting on-chain')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const provider = new BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const abi = [
        'function issue(address investor, uint256 tokenId, uint256 amount)',
      ]
      const contract = new Contract(contractAddr, abi, signer)
      const tx = await contract.issue(
        intent.wallet_address,
        BigInt(intent.token_id),
        BigInt(intent.quantity)
      )
      const receipt = await tx.wait()

      await api(`/investments/${intent.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ tx_hash: receipt.hash }),
      })
      setNotice(`Minted and confirmed tx ${receipt.hash}`)
      await loadAdminData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Issuer mint failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateProperty(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const created = await api<PropertyItem>('/admin/properties', {
        method: 'POST',
        body: JSON.stringify({
          slug: newPropSlug,
          name: newPropName,
          city: newPropCity,
          address_label: `${newPropCity} Commercial District (Fictional)`,
          description: 'Created via Admin Console for educational demonstration.',
          valuation_paise: newPropSupply * newPropPriceInr * 100,
          token_id: newPropTokenId,
          total_supply: newPropSupply,
          token_price_paise: newPropPriceInr * 100,
          floors_count: 10,
        }),
      })
      setNotice(`Created fictional property ${created.name}`)
      setNewPropSlug('')
      setNewPropName('')
      await loadAdminData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create property')
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateDistribution(e: FormEvent) {
    e.preventDefault()
    if (!selectedPropId) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const created = await api<DistributionItem>('/admin/distributions', {
        method: 'POST',
        body: JSON.stringify({
          property_id: selectedPropId,
          title: distTitle,
          snapshot_block: distSnapshotBlock,
          total_amount_paise: distAmountInr * 100,
        }),
      })
      setLastDist(created)
      setNotice(
        `Prepared distribution #${created.onchain_distribution_id} with Merkle root ${created.merkle_root}`
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to prepare distribution'
      )
    } finally {
      setBusy(false)
    }
  }

  async function handlePublishAndFundOnChain() {
    if (!lastDist || !window.ethereum) return
    if (!DIVIDEND_CONTRACT_ADDRESS || !DEMO_TOKEN_ADDRESS) {
      setError(
        'Configure VITE_DIVIDEND_CONTRACT_ADDRESS and VITE_DEMO_TOKEN_ADDRESS to publish on-chain.'
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      const prop = properties.find((p) => p.id === lastDist.property_id)
      const provider = new BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const adminAddr = await signer.getAddress()

      const distAbi = [
        'function createDistribution(uint256 distributionId, uint256 propertyTokenId, uint256 snapshotBlock, uint256 totalAmount, bytes32 merkleRoot)',
        'function fundDistribution(uint256 distributionId, uint256 amount)',
      ]
      const tokenAbi = [
        'function mint(address to, uint256 amount)',
        'function approve(address spender, uint256 value) returns (bool)',
      ]
      const demoInr = new Contract(DEMO_TOKEN_ADDRESS, tokenAbi, signer)
      const distributor = new Contract(DIVIDEND_CONTRACT_ADDRESS, distAbi, signer)

      await (
        await demoInr.mint(adminAddr, BigInt(lastDist.total_amount_paise))
      ).wait()
      await (
        await demoInr.approve(
          DIVIDEND_CONTRACT_ADDRESS,
          BigInt(lastDist.total_amount_paise)
        )
      ).wait()
      await (
        await distributor.createDistribution(
          BigInt(lastDist.onchain_distribution_id),
          BigInt(prop?.token_id || '1'),
          BigInt(lastDist.snapshot_block),
          BigInt(lastDist.total_amount_paise),
          lastDist.merkle_root
        )
      ).wait()
      await (
        await distributor.fundDistribution(
          BigInt(lastDist.onchain_distribution_id),
          BigInt(lastDist.total_amount_paise)
        )
      ).wait()
      setNotice(
        `Published & funded distribution #${lastDist.onchain_distribution_id} on-chain!`
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'On-chain distribution publish failed'
      )
    } finally {
      setBusy(false)
    }
  }

  if (!user || !isAdmin) {
    return (
      <section className="border border-[#DADBD6] bg-white p-8">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
          ADMINISTRATION
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#252B2D]">
          Admin role required
        </h1>
        <p className="mt-2 max-w-lg text-sm text-[#737A7D]">
          Sign in with the seeded educational demo admin account (
          <code className="bg-[#F3F1EB] px-1">admin@estatex.demo</code>) to review mock KYC, authorize token mints, inspect cap tables, and prepare Merkle distributions.
        </p>
        <Button
          type="button"
          className="mt-5"
          onClick={() => setAuthModalOpen(true)}
        >
          Sign in as Demo Admin
        </Button>
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.16em] text-[#737A7D]">
          ISSUER & COMPLIANCE CONSOLE
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
          Admin Operations
        </h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['kyc', 'Mock KYC Queue'],
            ['intents', 'Intents & Issuer Mint'],
            ['properties', 'Properties & Cap Table'],
            ['distributions', 'Merkle Distributions'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[42px] border px-4 text-xs font-semibold ${
              tab === key
                ? 'border-[#252B2D] bg-[#252B2D] text-white'
                : 'border-[#DADBD6] bg-white text-[#737A7D]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="border border-[#B6534B]/40 bg-[#B6534B]/10 p-3 text-xs text-[#B6534B]">
          {error}
        </p>
      )}
      {notice && (
        <p className="border border-[#287D6B]/40 bg-[#287D6B]/10 p-3 text-xs text-[#287D6B]">
          {notice}
        </p>
      )}

      {tab === 'kyc' && (
        <div className="border border-[#DADBD6] bg-white p-6">
          <h2 className="text-lg font-semibold">Mock KYC Review</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DADBD6] font-semibold uppercase text-[#737A7D]">
                  <th className="py-3 pr-4">User</th>
                  <th className="py-3 pr-4">Risk</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {kycRecords.map((rec) => (
                  <tr key={rec.id} className="border-b border-[#ECEAE4]">
                    <td className="py-3 pr-4">
                      <span className="font-semibold">{rec.user_name}</span>
                      <span className="block text-[#737A7D]">{rec.user_email}</span>
                    </td>
                    <td className="py-3 pr-4">{rec.mock_risk_level}</td>
                    <td className="py-3 pr-4 font-semibold">{rec.status}</td>
                    <td className="py-3 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewKyc(rec.id, 'VERIFIED')}
                        className="border border-[#287D6B] px-2.5 py-1 text-[#287D6B] hover:bg-[#287D6B]/10"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewKyc(rec.id, 'REJECTED')}
                        className="border border-[#B6534B] px-2.5 py-1 text-[#B6534B] hover:bg-[#B6534B]/10"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'intents' && (
        <div className="border border-[#DADBD6] bg-white p-6 space-y-4">
          <h2 className="text-lg font-semibold">Investment Intents & Issuer Mint</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DADBD6] font-semibold uppercase text-[#737A7D]">
                  <th className="py-3 pr-4">Property</th>
                  <th className="py-3 pr-4">Wallet</th>
                  <th className="py-3 pr-4">Qty</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Issuer Action</th>
                </tr>
              </thead>
              <tbody>
                {intents.map((intent) => (
                  <tr key={intent.id} className="border-b border-[#ECEAE4]">
                    <td className="py-3 pr-4">
                      {intent.property_name} (#{intent.token_id})
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      {shortenAddress(intent.wallet_address)}
                    </td>
                    <td className="py-3 pr-4 font-semibold">{intent.quantity}</td>
                    <td className="py-3 pr-4">{intent.status}</td>
                    <td className="py-3">
                      {intent.status === 'PENDING_CHAIN' ? (
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAdminMintAndConfirm(intent)}
                          className="px-3 py-1.5 text-xs"
                        >
                          Mint & Confirm
                        </Button>
                      ) : (
                        <span className="text-[#737A7D]">
                          {intent.tx_hash ? shortenAddress(intent.tx_hash) : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'properties' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleCreateProperty}
            className="border border-[#DADBD6] bg-white p-6 space-y-4"
          >
            <h2 className="text-lg font-semibold">Add Fictional Property</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block text-[#737A7D]">Slug</label>
                <input
                  required
                  value={newPropSlug}
                  onChange={(e) => setNewPropSlug(e.target.value)}
                  placeholder="horizon-plaza"
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#737A7D]">Name</label>
                <input
                  required
                  value={newPropName}
                  onChange={(e) => setNewPropName(e.target.value)}
                  placeholder="Horizon Plaza"
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#737A7D]">City</label>
                <input
                  required
                  value={newPropCity}
                  onChange={(e) => setNewPropCity(e.target.value)}
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#737A7D]">Token ID</label>
                <input
                  required
                  value={newPropTokenId}
                  onChange={(e) => setNewPropTokenId(e.target.value)}
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#737A7D]">Total Supply</label>
                <input
                  type="number"
                  min={1}
                  value={newPropSupply}
                  onChange={(e) => setNewPropSupply(Number(e.target.value) || 1000)}
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#737A7D]">Token Price (INR)</label>
                <input
                  type="number"
                  min={1}
                  value={newPropPriceInr}
                  onChange={(e) => setNewPropPriceInr(Number(e.target.value) || 1000)}
                  className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
                />
              </div>
            </div>
            <Button type="submit" disabled={busy}>
              Create Property
            </Button>
          </form>

          <div className="border border-[#DADBD6] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Cap Table & Analytics</h2>
              <select
                value={selectedPropId}
                onChange={(e) => setSelectedPropId(e.target.value)}
                className="border border-[#DADBD6] bg-[#F8F7F3] px-3 py-1.5 text-xs"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {capTable && (
              <>
                <p className="text-xs text-[#737A7D]">
                  Denominator: {capTable.denominator_definition}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard
                    label="Supply Used"
                    value={`${capTable.analytics.token_supply_used_pct}%`}
                  />
                  <StatCard
                    label="Occupancy"
                    value={`${capTable.analytics.occupancy_pct}%`}
                  />
                  <StatCard
                    label="Distributions Paid"
                    value={formatCurrency(capTable.analytics.distribution_paid_paise)}
                  />
                  <StatCard
                    label="Market Volume"
                    value={formatCurrency(capTable.analytics.marketplace_volume_paise)}
                  />
                </div>

                {capTable.rows.length > 0 ? (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={capTable.rows}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E3DC" />
                        <XAxis dataKey="email" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar
                          dataKey="token_balance"
                          name="Tokens Held"
                          fill="#8B7355"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[#737A7D]">
                    No confirmed investor holdings for this property yet.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'distributions' && (
        <div className="border border-[#DADBD6] bg-white p-6 space-y-5">
          <h2 className="text-lg font-semibold">Prepare Snapshot Distribution</h2>
          <form onSubmit={handleCreateDistribution} className="grid gap-4 sm:grid-cols-2 text-xs">
            <div>
              <label className="block text-[#737A7D]">Property</label>
              <select
                value={selectedPropId}
                onChange={(e) => setSelectedPropId(e.target.value)}
                className="mt-1 w-full border border-[#DADBD6] bg-white px-3 py-2"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#737A7D]">Title</label>
              <input
                required
                value={distTitle}
                onChange={(e) => setDistTitle(e.target.value)}
                className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[#737A7D]">Snapshot Block</label>
              <input
                type="number"
                min={0}
                value={distSnapshotBlock}
                onChange={(e) => setDistSnapshotBlock(Number(e.target.value) || 0)}
                className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[#737A7D]">Total Demo Payout (INR)</label>
              <input
                type="number"
                min={1}
                value={distAmountInr}
                onChange={(e) => setDistAmountInr(Number(e.target.value) || 100)}
                className="mt-1 w-full border border-[#DADBD6] px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy}>
                Build Merkle Snapshot
              </Button>
            </div>
          </form>

          {lastDist && (
            <div className="border border-[#DADBD6] bg-[#F8F7F3] p-4 text-xs space-y-2">
              <p className="font-semibold">
                Distribution #{lastDist.onchain_distribution_id} Ready
              </p>
              <p className="font-mono break-all">Root: {lastDist.merkle_root}</p>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void handlePublishAndFundOnChain()}
              >
                Publish Root & Fund Contract via MetaMask
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

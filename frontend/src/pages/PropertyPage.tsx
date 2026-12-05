import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import BuildingScene from '../components/building/BuildingScene'
import FloorSelector from '../components/building/FloorSelector'
import UnitInspector from '../components/building/UnitInspector'
import InvestmentCalculator from '../components/property/InvestmentCalculator'
import Button from '../components/ui/Button'
import Skeleton from '../components/ui/Skeleton'
import StatCard from '../components/ui/StatCard'
import { api } from '../lib/api'
import { formatCurrency } from '../lib/formatCurrency'
import type { FloorItem, PropertyItem, UnitItem } from '../lib/types'

export default function PropertyPage() {
  const { propertyId } = useParams()
  const [property, setProperty] = useState<PropertyItem | null>(null)
  const [floors, setFloors] = useState<FloorItem[]>([])
  const [selectedFloor, setSelectedFloor] = useState(8)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [investOpen, setInvestOpen] = useState(false)
  const [investUnit, setInvestUnit] = useState<UnitItem | null>(null)

  const loadData = useCallback(async () => {
    if (!propertyId) return
    setLoading(true)
    setError(null)
    try {
      const [propData, floorData] = await Promise.all([
        api<PropertyItem>(`/properties/${propertyId}`),
        api<FloorItem[]>(`/properties/${propertyId}/floors`),
      ])
      setProperty(propData)
      setFloors(floorData)
      setSelectedFloor((prev) =>
        floorData.some((f) => f.floor_number === prev)
          ? prev
          : floorData[0]?.floor_number ?? 1
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load property')
    } finally {
      setLoading(false)
    }
  }, [propertyId])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadData])

  if (loading) {
    return (
      <section className="space-y-5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[460px] w-full" />
      </section>
    )
  }

  if (error || !property) {
    return (
      <section className="border border-[#DADBD6] bg-white p-8">
        <p className="text-sm text-[#B6534B]">{error || 'Property not found'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-2 text-xs font-semibold underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Explore
        </Link>
      </section>
    )
  }

  const activeFloor = floors.find((f) => f.floor_number === selectedFloor)
  const units = activeFloor?.units ?? []

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#737A7D] hover:text-[#252B2D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Explore</span>
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
            {property.name}
          </h1>
          <p className="mt-1 text-sm text-[#737A7D]">{property.address_label}</p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setInvestUnit(null)
            setInvestOpen(true)
          }}
        >
          Invest in {property.name}
        </Button>
      </div>

      <p className="max-w-3xl text-sm leading-relaxed text-[#252B2D]">
        {property.description}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Fictional Valuation"
          value={formatCurrency(property.valuation_paise)}
        />
        <StatCard
          label="Token Unit Price"
          value={formatCurrency(property.token_price_paise)}
          sublabel={`ERC-1155 Token ID #${property.token_id}`}
        />
        <StatCard
          label="Available Supply"
          value={property.available_supply.toLocaleString('en-IN')}
          sublabel={`of ${property.total_supply.toLocaleString('en-IN')} units`}
          accent="positive"
        />
        <StatCard
          label="Floors"
          value={String(property.floors_count)}
          sublabel={`Status: ${property.status}`}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4 border border-[#DADBD6] bg-[#F3F1EB] p-4 lg:grid-cols-[120px_minmax(0,1fr)]">
          <FloorSelector
            floors={floors}
            selectedFloor={selectedFloor}
            onSelectFloor={(f) => {
              setSelectedFloor(f)
              setSelectedUnitId(null)
            }}
          />
          <div className="h-[420px] border border-[#DADBD6] bg-[#E8E7E1]">
            <BuildingScene
              floorsCount={property.floors_count}
              selectedFloor={selectedFloor}
              onSelectFloor={(f) => {
                setSelectedFloor(f)
                setSelectedUnitId(null)
              }}
            />
          </div>
        </div>

        <UnitInspector
          property={property}
          selectedFloor={selectedFloor}
          units={units}
          selectedUnitId={selectedUnitId}
          onSelectUnit={setSelectedUnitId}
          onStartInvest={(unit) => {
            setInvestUnit(unit)
            setInvestOpen(true)
          }}
        />
      </div>

      <div className="flex items-start gap-3 border border-[#DADBD6] bg-white p-4 text-xs leading-relaxed text-[#737A7D]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B47B35]" />
        <p>
          Regulatory & educational notice: This prototype simulates fractional property investment tokens for learning and demonstration only. It is not a SEBI SM REIT offering and does not grant legal ownership or guaranteed rental income.
        </p>
      </div>

      <InvestmentCalculator
        open={investOpen}
        onClose={() => setInvestOpen(false)}
        property={property}
        unit={investUnit}
        onConfirmed={() => void loadData()}
      />
    </section>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Box, List, RefreshCw } from 'lucide-react'
import { useAppContext } from '../app/useAppContext'
import BuildingScene from '../components/building/BuildingScene'
import FloorSelector from '../components/building/FloorSelector'
import UnitInspector from '../components/building/UnitInspector'
import InvestmentCalculator from '../components/property/InvestmentCalculator'
import PropertyCard from '../components/property/PropertyCard'
import Button from '../components/ui/Button'
import Skeleton from '../components/ui/Skeleton'
import StatCard from '../components/ui/StatCard'
import { api } from '../lib/api'
import { formatCurrency } from '../lib/formatCurrency'
import type { FloorItem, PropertyItem, UnitItem } from '../lib/types'

export default function ExplorePage() {
  const { searchQuery } = useAppContext()
  const [searchParams, setSearchParams] = useSearchParams()

  const [properties, setProperties] = useState<PropertyItem[]>([])
  const [floors, setFloors] = useState<FloorItem[]>([])
  const [loadingProps, setLoadingProps] = useState(true)
  const [loadingFloors, setLoadingFloors] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'3d' | 'list'>('3d')
  const [investOpen, setInvestOpen] = useState(false)
  const [investUnit, setInvestUnit] = useState<UnitItem | null>(null)

  const selectedPropertySlug = searchParams.get('property') || 'the-meridian'
  const selectedFloorParam = Number(searchParams.get('floor') || '8')
  const selectedUnitParam = searchParams.get('unit')

  const loadProperties = useCallback(async () => {
    setLoadingProps(true)
    setError(null)
    try {
      const list = await api<PropertyItem[]>('/properties')
      setProperties(list)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach FastAPI backend. Start the API server and retry.'
      )
    } finally {
      setLoadingProps(false)
    }
  }, [])

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadProperties()
    }, 0)
    return () => window.clearTimeout(id)
  }, [loadProperties])

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return properties
    return properties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.address_label.toLowerCase().includes(q)
    )
  }, [properties, searchQuery])

  const activeProperty = useMemo(() => {
    return (
      properties.find(
        (p) => p.slug === selectedPropertySlug || p.id === selectedPropertySlug
      ) ??
      properties[0] ??
      null
    )
  }, [properties, selectedPropertySlug])

  const loadFloors = useCallback(async (propertyId: string) => {
    setLoadingFloors(true)
    try {
      const data = await api<FloorItem[]>(`/properties/${propertyId}/floors`)
      setFloors(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load floor inventory'
      )
    } finally {
      setLoadingFloors(false)
    }
  }, [])

  useEffect(() => {
    if (!activeProperty) return
    const id = window.setTimeout(() => {
      void loadFloors(activeProperty.id)
    }, 0)
    return () => window.clearTimeout(id)
  }, [activeProperty, loadFloors])

  const selectedFloor = useMemo(() => {
    if (floors.length === 0) return selectedFloorParam || 8
    const exists = floors.some((f) => f.floor_number === selectedFloorParam)
    return exists ? selectedFloorParam : floors[Math.min(7, floors.length - 1)].floor_number
  }, [floors, selectedFloorParam])

  const activeFloorObj = floors.find((f) => f.floor_number === selectedFloor)
  const floorUnits = activeFloorObj?.units ?? []

  const availableFloorNumbers = useMemo(
    () =>
      floors
        .filter((f) => f.units.some((u) => u.status === 'AVAILABLE'))
        .map((f) => f.floor_number),
    [floors]
  )

  function updateSelection(next: {
    property?: string
    floor?: number
    unit?: string | null
  }) {
    const params = new URLSearchParams(searchParams)
    if (next.property !== undefined) params.set('property', next.property)
    if (next.floor !== undefined) params.set('floor', String(next.floor))
    if (next.unit !== undefined) {
      if (next.unit) params.set('unit', next.unit)
      else params.delete('unit')
    }
    setSearchParams(params, { replace: true })
  }

  function handleSelectProperty(prop: PropertyItem) {
    updateSelection({
      property: prop.slug,
      floor: Math.min(8, prop.floors_count || 8),
      unit: null,
    })
  }

  function handleSelectFloor(floorNumber: number) {
    updateSelection({
      property: activeProperty?.slug ?? 'the-meridian',
      floor: floorNumber,
      unit: null,
    })
  }

  function handleSelectUnit(unitId: string) {
    updateSelection({
      property: activeProperty?.slug ?? 'the-meridian',
      floor: selectedFloor,
      unit: unitId,
    })
  }

  function handleStartInvest(unit: UnitItem | null) {
    setInvestUnit(unit)
    setInvestOpen(true)
  }

  const totalSupplyAll = properties.reduce((s, p) => s + p.total_supply, 0)
  const totalAvailableAll = properties.reduce((s, p) => s + p.available_supply, 0)

  if (loadingProps) {
    return (
      <section className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[480px] w-full" />
          <Skeleton className="h-[480px] w-full" />
        </div>
      </section>
    )
  }

  if (error && properties.length === 0) {
    return (
      <section className="border border-[#B6534B]/40 bg-white p-8">
        <p className="text-xs font-semibold tracking-[0.14em] text-[#B6534B] uppercase">
          BACKEND CONNECTION ISSUE
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#252B2D]">
          Unable to load fictional properties
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[#737A7D]">{error}</p>
        <p className="mt-3 text-xs text-[#737A7D]">
          Ensure FastAPI is running on <code className="bg-[#F3F1EB] px-1">http://127.0.0.1:8000</code> and PostgreSQL migrations have been applied.
        </p>
        <Button
          type="button"
          className="mt-5 gap-2"
          onClick={() => void loadProperties()}
        >
          <RefreshCw className="h-4 w-4" />
          <span>Retry Connection</span>
        </Button>
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#737A7D]">
            PROPERTY DISCOVERY
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-[#252B2D]">
            Explore properties
          </h1>
          <p className="mt-1.5 text-sm text-[#737A7D]">
            Rotate the 3D building or use the synchronized floor list to inspect fractional units.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`inline-flex min-h-[44px] items-center gap-2 border px-3.5 text-xs font-medium ${
              viewMode === '3d'
                ? 'border-[#252B2D] bg-[#252B2D] text-white'
                : 'border-[#DADBD6] bg-white text-[#252B2D]'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3D Stage</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex min-h-[44px] items-center gap-2 border px-3.5 text-xs font-medium ${
              viewMode === 'list'
                ? 'border-[#252B2D] bg-[#252B2D] text-white'
                : 'border-[#DADBD6] bg-white text-[#252B2D]'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>List Fallback</span>
          </button>
        </div>
      </div>

      {/* Main 3D Stage + Floor Selector + Inspector */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="border border-[#DADBD6] bg-[#F3F1EB]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DADBD6] bg-white px-5 py-4">
            <div>
              <p className="text-[11px] tracking-[0.14em] text-[#737A7D] uppercase">
                ACTIVE PROPERTY MODEL · {activeProperty?.city}
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-[#252B2D]">
                {activeProperty?.name}
              </h2>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#737A7D]">
              <span>
                Token Price:{' '}
                <strong className="text-[#252B2D]">
                  {activeProperty
                    ? formatCurrency(activeProperty.token_price_paise)
                    : '—'}
                </strong>
              </span>
              <span>
                Available:{' '}
                <strong className="text-[#252B2D]">
                  {activeProperty?.available_supply.toLocaleString('en-IN')}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid gap-4 p-4 lg:grid-cols-[120px_minmax(0,1fr)]">
            <FloorSelector
              floors={floors}
              selectedFloor={selectedFloor}
              onSelectFloor={handleSelectFloor}
            />

            {viewMode === '3d' ? (
              <div className="h-[46vh] min-h-[340px] w-full overflow-hidden border border-[#DADBD6] bg-[#E8E7E1] lg:h-[430px]">
                <BuildingScene
                  floorsCount={activeProperty?.floors_count || 14}
                  selectedFloor={selectedFloor}
                  availableFloors={availableFloorNumbers}
                  onSelectFloor={handleSelectFloor}
                />
              </div>
            ) : (
              <div className="max-h-[430px] space-y-2 overflow-y-auto border border-[#DADBD6] bg-white p-4">
                <p className="text-xs font-semibold tracking-wider text-[#737A7D] uppercase">
                  Non-3D Accessible Floor & Unit Directory
                </p>
                {floors.map((floor) => (
                  <div
                    key={floor.id}
                    className={`border p-3 ${
                      floor.floor_number === selectedFloor
                        ? 'border-[#8B7355] bg-[#FAF9F5]'
                        : 'border-[#DADBD6]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleSelectFloor(floor.floor_number)}
                        className="text-sm font-semibold text-[#252B2D] underline"
                      >
                        {floor.label}
                      </button>
                      <span className="text-xs text-[#737A7D]">
                        {floor.units.length} unit(s)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {loadingFloors ? (
          <Skeleton className="h-[480px] w-full" />
        ) : (
          <UnitInspector
            property={activeProperty}
            selectedFloor={selectedFloor}
            units={floorUnits}
            selectedUnitId={selectedUnitParam}
            onSelectUnit={handleSelectUnit}
            onStartInvest={handleStartInvest}
          />
        )}
      </div>

      {/* Lower strip: market stats + featured properties */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Featured Demo Buildings"
          value={String(properties.length)}
          sublabel="Fictional commercial towers"
        />
        <StatCard
          label="Total Demo Token Supply"
          value={totalSupplyAll.toLocaleString('en-IN')}
          sublabel="ERC-1155 testnet units"
        />
        <StatCard
          label="Remaining Available Units"
          value={totalAvailableAll.toLocaleString('en-IN')}
          sublabel="Subject to server-side validation"
          accent="positive"
        />
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wider text-[#737A7D] uppercase">
          Featured Fictional Properties
        </h2>
        {filteredProperties.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredProperties.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                selected={activeProperty?.id === prop.id}
                onSelect={handleSelectProperty}
              />
            ))}
          </div>
        ) : (
          <p className="border border-dashed border-[#DADBD6] bg-white p-6 text-sm text-[#737A7D]">
            No properties matched &ldquo;{searchQuery}&rdquo;.
          </p>
        )}
      </div>

      <InvestmentCalculator
        open={investOpen}
        onClose={() => setInvestOpen(false)}
        property={activeProperty}
        unit={investUnit}
        onConfirmed={() => {
          void loadProperties()
          if (activeProperty) void loadFloors(activeProperty.id)
        }}
      />
    </section>
  )
}

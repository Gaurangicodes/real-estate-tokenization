import type { PropertyItem, UnitItem } from '../../lib/types'
import { formatCurrency } from '../../lib/formatCurrency'
import Button from '../ui/Button'

interface UnitInspectorProps {
  property: PropertyItem | null
  selectedFloor: number
  units: UnitItem[]
  selectedUnitId: string | null
  onSelectUnit: (unitId: string) => void
  onStartInvest: (unit: UnitItem | null) => void
}

function statusBadge(status: string) {
  switch (status) {
    case 'AVAILABLE':
      return 'border-[#287D6B]/30 bg-[#287D6B]/10 text-[#287D6B]'
    case 'RESERVED':
      return 'border-[#B47B35]/30 bg-[#B47B35]/10 text-[#B47B35]'
    case 'PAUSED':
      return 'border-[#B6534B]/30 bg-[#B6534B]/10 text-[#B6534B]'
    default:
      return 'border-[#DADBD6] bg-[#ECEAE4] text-[#737A7D]'
  }
}

export default function UnitInspector({
  property,
  selectedFloor,
  units,
  selectedUnitId,
  onSelectUnit,
  onStartInvest,
}: UnitInspectorProps) {
  const selectedUnit =
    units.find((u) => u.id === selectedUnitId || u.unit_code === selectedUnitId) ??
    null

  const supplyPercent =
    selectedUnit && selectedUnit.total_supply > 0
      ? Math.round(
          (selectedUnit.available_supply / selectedUnit.total_supply) * 100
        )
      : property && property.total_supply > 0
      ? Math.round((property.available_supply / property.total_supply) * 100)
      : 0

  const canInvest =
    property?.status === 'ACTIVE' &&
    (!selectedUnit || selectedUnit.status === 'AVAILABLE')

  return (
    <aside className="border border-[#DADBD6] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
            FLOOR INSPECTOR
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-[#252B2D]">
            Floor {String(selectedFloor).padStart(2, '0')}
          </h2>
        </div>

        {property && (
          <span className="border border-[#DADBD6] bg-[#F8F7F3] px-2.5 py-1 text-[11px] font-medium text-[#737A7D]">
            Token ID #{property.token_id}
          </span>
        )}
      </div>

      <div className="my-4 border-t border-[#DADBD6]" />

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#252B2D]">Units on floor</h3>
        <span className="text-xs text-[#737A7D]">{units.length} units</span>
      </div>

      <div className="mt-3 space-y-2.5">
        {units.length > 0 ? (
          units.map((unit) => {
            const isSelected = selectedUnit?.id === unit.id
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => onSelectUnit(unit.id)}
                className={`min-h-[44px] w-full border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#8B7355] bg-[#F3F1EB]'
                    : 'border-[#DADBD6] bg-white hover:bg-[#F8F7F3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#242A2C]">
                    {unit.name}
                  </span>
                  <span className="font-mono text-[11px] text-[#737A7D]">
                    {unit.unit_code}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#737A7D]">
                    {unit.area_sqft.toLocaleString('en-IN')} sq. ft. · {unit.occupancy}% occ.
                  </span>
                  <span
                    className={`border px-2 py-0.5 text-[10px] font-semibold ${statusBadge(
                      unit.status
                    )}`}
                  >
                    {unit.status}
                  </span>
                </div>
              </button>
            )
          })
        ) : (
          <p className="border border-dashed border-[#DADBD6] p-4 text-sm text-[#737A7D]">
            No demonstration units configured for this floor.
          </p>
        )}
      </div>

      {selectedUnit && (
        <div className="mt-5 border-t border-[#DADBD6] pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
              UNIT DETAILS · {selectedUnit.unit_code}
            </p>
            <span
              className={`border px-2 py-0.5 text-[10px] font-semibold ${statusBadge(
                selectedUnit.status
              )}`}
            >
              {selectedUnit.status}
            </span>
          </div>

          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Area</span>
              <span>{selectedUnit.area_sqft.toLocaleString('en-IN')} sq. ft.</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Fictional valuation</span>
              <span>{formatCurrency(selectedUnit.valuation_paise)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Token unit price</span>
              <span className="font-semibold">
                {formatCurrency(selectedUnit.token_price_paise)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Available supply</span>
              <span>
                {selectedUnit.available_supply.toLocaleString('en-IN')} /{' '}
                {selectedUnit.total_supply.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Occupancy</span>
              <span>{selectedUnit.occupancy}%</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#737A7D]">Illustrative monthly rent</span>
              <span>{formatCurrency(selectedUnit.illustrative_monthly_rent_paise)}</span>
            </div>
          </div>

          {/* Available supply progress bar */}
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden bg-[#ECEAE4]">
              <div
                className="h-full bg-[#8B7355] transition-all"
                style={{ width: `${supplyPercent}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-[#737A7D]">
              {supplyPercent}% demo fractional units remaining
            </p>
          </div>
        </div>
      )}

      {/* Primary Invest CTA */}
      <div className="mt-5 border-t border-[#DADBD6] pt-4">
        <Button
          type="button"
          className="w-full"
          disabled={!canInvest}
          onClick={() => onStartInvest(selectedUnit)}
        >
          {selectedUnit?.status === 'SOLD OUT'
            ? 'Unit Sold Out (Inspect Only)'
            : selectedUnit?.status === 'RESERVED'
            ? 'Reserved (Cannot Buy)'
            : 'Simulate Fractional Investment'}
        </Button>

        <p className="mt-3 text-[11px] leading-5 text-[#737A7D]">
          Illustrative sample figures only. Property investment tokens are educational testnet units and do not create legal ownership of underlying land or buildings.
        </p>
      </div>
    </aside>
  )
}

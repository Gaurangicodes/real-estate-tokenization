import { Link } from 'react-router-dom'
import { ArrowUpRight, Building2, MapPin } from 'lucide-react'
import type { PropertyItem } from '../../lib/types'
import { formatCurrency } from '../../lib/formatCurrency'

interface PropertyCardProps {
  property: PropertyItem
  selected?: boolean
  onSelect?: (property: PropertyItem) => void
}

export default function PropertyCard({
  property,
  selected = false,
  onSelect,
}: PropertyCardProps) {
  const soldPct =
    property.total_supply > 0
      ? Math.round(
          ((property.total_supply - property.available_supply) /
            property.total_supply) *
            100
        )
      : 0

  return (
    <div
      className={`border bg-white p-5 transition-colors ${
        selected ? 'border-[#8B7355] bg-[#FAF9F5]' : 'border-[#DADBD6]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#737A7D]">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            <span>{property.city}</span>
          </p>
          <h3 className="mt-1 text-lg font-semibold text-[#252B2D]">
            {property.name}
          </h3>
        </div>

        <span className="border border-[#DADBD6] bg-[#F8F7F3] px-2 py-0.5 text-[10px] font-semibold text-[#287D6B]">
          {property.status}
        </span>
      </div>

      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#737A7D]">
        {property.address_label}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#DADBD6] pt-3 text-xs">
        <div>
          <span className="block text-[10px] text-[#737A7D]">Valuation</span>
          <span className="mt-0.5 block font-semibold">
            {formatCurrency(property.valuation_paise)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] text-[#737A7D]">Token Price</span>
          <span className="mt-0.5 block font-semibold">
            {formatCurrency(property.token_price_paise)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] text-[#737A7D]">Subscribed</span>
          <span className="mt-0.5 block font-semibold">{soldPct}%</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {onSelect && (
          <button
            type="button"
            onClick={() => onSelect(property)}
            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 border px-3 text-xs font-medium ${
              selected
                ? 'border-[#8B7355] bg-[#252B2D] text-white'
                : 'border-[#DADBD6] bg-[#F8F7F3] text-[#252B2D] hover:bg-[#EAE8E1]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{selected ? 'Active in 3D' : 'Load in 3D'}</span>
          </button>
        )}

        <Link
          to={`/properties/${property.slug}`}
          className="inline-flex min-h-[40px] items-center justify-center gap-1 border border-[#DADBD6] bg-white px-3 text-xs font-medium text-[#252B2D] hover:bg-[#EAE8E1]"
        >
          <span>Details</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}

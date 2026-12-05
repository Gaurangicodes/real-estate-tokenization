import type { FloorItem } from '../../lib/types'

interface FloorSelectorProps {
  floors: FloorItem[]
  selectedFloor: number
  onSelectFloor: (floorNumber: number) => void
}

export default function FloorSelector({
  floors,
  selectedFloor,
  onSelectFloor,
}: FloorSelectorProps) {
  const orderedDesc = [...floors].sort(
    (a, b) => b.floor_number - a.floor_number
  )

  return (
    <div aria-label="Floor selector">
      {/* Desktop vertical floor list */}
      <div className="hidden max-h-[430px] flex-col gap-1.5 overflow-y-auto pr-1 lg:flex">
        {orderedDesc.map((floor) => {
          const isSelected = floor.floor_number === selectedFloor
          const availCount = floor.units.filter(
            (u) => u.status === 'AVAILABLE'
          ).length
          return (
            <button
              key={floor.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectFloor(floor.floor_number)}
              className={`flex min-h-[44px] items-center justify-between gap-2 border px-3 py-2 text-left text-xs transition-colors ${
                isSelected
                  ? 'border-[#8B7355] bg-[#EAE8E1] font-semibold text-[#242A2C]'
                  : 'border-[#DADBD6] bg-white text-[#737A7D] hover:bg-[#F8F7F3] hover:text-[#242A2C]'
              }`}
            >
              <span>F{String(floor.floor_number).padStart(2, '0')}</span>
              <span
                className={`text-[10px] ${
                  availCount > 0 ? 'text-[#287D6B]' : 'text-[#929795]'
                }`}
              >
                {availCount > 0 ? `${availCount} Avail` : 'Full'}
              </span>
            </button>
          )
        })}
      </div>

      {/* Mobile & tablet horizontal floor strip */}
      <div className="flex gap-2 overflow-x-auto pb-2 lg:hidden">
        {orderedDesc.map((floor) => {
          const isSelected = floor.floor_number === selectedFloor
          return (
            <button
              key={floor.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectFloor(floor.floor_number)}
              className={`min-h-[44px] shrink-0 border px-3.5 py-2 text-xs transition-colors ${
                isSelected
                  ? 'border-[#8B7355] bg-[#252B2D] font-semibold text-white'
                  : 'border-[#DADBD6] bg-white text-[#252B2D]'
              }`}
            >
              Floor {String(floor.floor_number).padStart(2, '0')}
            </button>
          )
        })}
      </div>
    </div>
  )
}

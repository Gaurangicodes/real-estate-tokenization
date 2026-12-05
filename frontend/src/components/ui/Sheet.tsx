import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
}

export default function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: SheetProps) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#242A2C]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="max-h-[90vh] w-full overflow-y-auto border border-[#DADBD6] bg-[#F8F7F3] shadow-xl sm:max-w-xl">
        {/* Mobile bottom-sheet handle */}
        <div className="flex justify-center pt-3 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[#C9C5BB]" />
        </div>

        <div className="flex items-start justify-between gap-4 border-b border-[#DADBD6] bg-white px-6 py-5">
          <div>
            {subtitle && (
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
                {subtitle}
              </p>
            )}
            <h2 className="mt-1 text-xl font-semibold text-[#242A2C]">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex h-10 w-10 items-center justify-center border border-[#DADBD6] bg-white text-[#242A2C] hover:bg-[#EAE8E1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

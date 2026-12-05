interface StatCardProps {
  label: string
  value: string
  sublabel?: string
  accent?: 'default' | 'positive' | 'warning' | 'danger'
}

export default function StatCard({
  label,
  value,
  sublabel,
  accent = 'default',
}: StatCardProps) {
  const accentClasses = {
    default: 'text-[#242A2C]',
    positive: 'text-[#287D6B]',
    warning: 'text-[#B47B35]',
    danger: 'text-[#B6534B]',
  }

  return (
    <div className="border border-[#DADBD6] bg-white p-5">
      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#737A7D] uppercase">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${accentClasses[accent]}`}>
        {value}
      </p>
      {sublabel && (
        <p className="mt-1.5 text-xs text-[#737A7D]">{sublabel}</p>
      )}
    </div>
  )
}

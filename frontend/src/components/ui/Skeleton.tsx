
interface SkeletonProps {
  className?: string
}

export default function Skeleton({
  className = '',
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-[#E5E3DC] ${className}`}
    />
  )
}

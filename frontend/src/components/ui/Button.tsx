
import type { ButtonHTMLAttributes } from 'react'

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'text'
}

export default function Button({
  children,
  variant = 'primary',
  className = '',
  disabled,
  ...props
}: ButtonProps) {

  
const baseStyles =
  'inline-flex items-center justify-center px-5 py-3 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A58A63] disabled:cursor-not-allowed disabled:bg-[#E5E3DC] disabled:text-[#929795]'

  const variants = {
    primary:
      'bg-[#252B2D] text-white hover:bg-[#3B464A]',

    secondary:
      'border border-[#DADBD6] bg-white text-[#252B2D] hover:bg-[#EAE8E1]',

    text:
      'bg-transparent text-[#252B2D] hover:bg-[#EAE8E1]',
  }

  return (
    <button
      disabled={disabled}
      className={`${baseStyles} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

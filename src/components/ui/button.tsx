import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-200 cursor-pointer disabled:pointer-events-none disabled:opacity-40 disabled:cursor-not-allowed outline-none focus-visible:ring-2 focus-visible:ring-gold/50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:size-4',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-b from-gold to-gold-2 text-void font-semibold shadow-[0_8px_28px_rgba(224,179,90,0.28)] hover:brightness-110',
        gold:
          'bg-gradient-to-b from-[#f3d89a] to-gold-2 text-void font-semibold shadow-[0_10px_36px_rgba(224,179,90,0.32)] hover:brightness-110',
        ice: 'bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20',
        outline:
          'border border-brass/35 bg-panel/80 text-ink hover:border-gold/50 hover:bg-panel-2',
        ghost: 'text-mute hover:text-ink hover:bg-white/5',
        danger: 'bg-ruby/15 text-[#f0b4b4] border border-ruby/30 hover:bg-ruby/25',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-13 px-6 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }

function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
export type { ButtonProps }

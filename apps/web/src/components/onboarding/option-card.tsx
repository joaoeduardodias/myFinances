import {
  CircleCheckIcon,
  CircleIcon,
  type LucideIcon,
  SquareCheckIcon,
  SquareIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'

interface OptionCardProps {
  /** Shared by the radios of one question. */
  name: string
  label: string
  checked: boolean
  onSelect: () => void
  /** `radio` for one choice, `checkbox` for many. */
  kind?: 'radio' | 'checkbox'
  icon?: LucideIcon
  /** Smaller line under the label. */
  description?: string
  disabled?: boolean
}

/**
 * Tappable answer card of the onboarding, as in the FINORA design. A native
 * input sits inside the label, so keyboard and screen readers work as usual.
 */
export function OptionCard({
  name,
  label,
  checked,
  onSelect,
  kind = 'radio',
  icon: Icon,
  description,
  disabled = false,
}: OptionCardProps) {
  const Mark =
    kind === 'radio'
      ? checked
        ? CircleCheckIcon
        : CircleIcon
      : checked
        ? SquareCheckIcon
        : SquareIcon
  return (
    <label
      className={cn(
        'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-b-4 px-4 py-3.5 transition-colors',
        'has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-[3px]',
        'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70',
        checked
          ? 'border-primary bg-primary/10'
          : 'border-border bg-card hover:bg-muted',
      )}
    >
      <input
        type={kind}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="flex items-center gap-3">
        {Icon && <Icon className="text-primary size-5 shrink-0" aria-hidden />}
        <span className="flex flex-col">
          <span className="text-base">{label}</span>
          {description && (
            <span className="text-muted-foreground text-sm">{description}</span>
          )}
        </span>
      </span>
      <Mark
        className={cn(
          'size-5 shrink-0',
          checked ? 'text-primary' : 'text-muted-foreground',
        )}
        aria-hidden
      />
    </label>
  )
}

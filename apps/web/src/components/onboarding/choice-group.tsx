import type { UseFormRegisterReturn } from 'react-hook-form'

import { cn } from '@/lib/utils'

/** Radio group with the look of the theme selector: one card per option. */
export function ChoiceGroup({
  legend,
  options,
  register,
  error,
  columns = false,
}: {
  legend: string
  options: { value: string; label: string; hint?: string }[]
  register: UseFormRegisterReturn
  error?: string
  columns?: boolean
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={cn('grid gap-2', columns && 'sm:grid-cols-2')}>
        {options.map((option) => (
          <label
            key={option.value}
            className="border-input has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-ring flex min-h-11 cursor-pointer flex-col justify-center rounded-md border px-3 py-2 text-sm has-[:focus-visible]:ring-2"
          >
            <input
              type="radio"
              value={option.value}
              className="sr-only"
              {...register}
            />
            <span className="font-medium">{option.label}</span>
            {option.hint && (
              <span className="text-muted-foreground text-xs">
                {option.hint}
              </span>
            )}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </fieldset>
  )
}

import fino from '@/assets/fino.jpg'
import { cn } from '@/lib/utils'

/** The mascot JPEG has a white background: the light circle keeps it tidy on the dark theme. */
export function FinoAvatar({ className }: { className?: string }) {
  return (
    <img
      src={fino}
      alt="Fino, mascote do FINORA"
      className={cn(
        'size-16 shrink-0 rounded-full bg-white object-cover ring-2 ring-primary/30',
        className,
      )}
    />
  )
}

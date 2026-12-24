import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// sem isto o twMerge lê text-2xs/text-kpi como cor e apaga um quando vem junto de text-muted-foreground
const twMerge = extendTailwindMerge({ extend: { theme: { text: ['2xs', 'kpi'] } } })

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

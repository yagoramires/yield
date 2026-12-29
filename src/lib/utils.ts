import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// os nomes próprios do tema: sem isto o twMerge lê text-2xs como cor, ou deixa rounded-control junto de rounded-none
const twMerge = extendTailwindMerge({ extend: { theme: { text: ['2xs', 'kpi', 'titulo', 'heroi'], radius: ['card', 'control', 'tabs', 'ico'], shadow: ['card'] } } })

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/** Bloco cinza no lugar do que ainda não chegou. É um span para caber dentro de parágrafo; a animação está em index.css. */
function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return <span data-slot="skeleton" aria-hidden className={cn("block max-w-full rounded-md bg-foreground/10 motion-safe:animate-skeleton", className)} {...props} />
}

export { Skeleton }

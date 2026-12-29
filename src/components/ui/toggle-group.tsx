"use client"

import * as React from "react"
import { type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

import { toggleVariants } from "@/components/ui/toggle"

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
  }
>({
  size: "default",
  variant: "default",
  spacing: 0,
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
  }) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-control",
        // opções coladas: uma pílula só, igual às abas
        "data-[spacing=0]:data-[variant=outline]:rounded-tabs data-[spacing=0]:data-[variant=outline]:bg-muted data-[spacing=0]:data-[variant=outline]:p-[3px]",
        className
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        "w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10",
        "data-[spacing=0]:data-[variant=outline]:border-transparent data-[spacing=0]:data-[variant=outline]:text-tab-foreground data-[spacing=0]:data-[variant=outline]:shadow-none data-[spacing=0]:data-[variant=outline]:hover:bg-transparent data-[spacing=0]:data-[variant=outline]:hover:text-foreground",
        "data-[spacing=0]:data-[variant=outline]:data-[state=on]:bg-surface data-[spacing=0]:data-[variant=outline]:data-[state=on]:text-foreground data-[spacing=0]:data-[variant=outline]:data-[state=on]:shadow-sm dark:data-[spacing=0]:data-[variant=outline]:data-[state=on]:border-input dark:data-[spacing=0]:data-[variant=outline]:data-[state=on]:bg-input/30",
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

export { ToggleGroup, ToggleGroupItem }

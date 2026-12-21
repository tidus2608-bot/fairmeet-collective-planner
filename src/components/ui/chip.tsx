import * as React from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export interface FilterChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  selected: boolean;
  /** Optional icon shown when the chip is not selected (a check replaces it when selected). */
  icon?: React.ReactNode;
}

/*
 * Material 3 filter chip (https://m3.material.io/components/chips): 32px tall,
 * outlined when off, secondary container with a leading check mark when on.
 * Exposed to assistive tech as a toggle button.
 *
 * M3 Expressive: the chip changes shape with its state. Corners spring from
 * small (8px) when off to fully round when on, and square up while pressed.
 */
const FilterChip = React.forwardRef<HTMLButtonElement, FilterChipProps>(
  ({ className, selected, icon, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={selected}
      className={cn(
        "state-layer focus-ring shape-morph inline-flex h-8 items-center gap-2 border px-4 text-label-large active:rounded-extra-small disabled:pointer-events-none disabled:text-on-surface/38 [&_svg]:size-[18px] [&_svg]:shrink-0",
        (selected || icon) && "pl-2",
        selected
          ? "rounded-[16px] border-transparent bg-secondary-container text-on-secondary-container"
          : "rounded-small border-outline-variant text-on-surface-variant",
        className,
      )}
      {...props}
    >
      {selected ? <Check aria-hidden /> : icon}
      {children}
    </button>
  ),
);
FilterChip.displayName = "FilterChip";

export { FilterChip };

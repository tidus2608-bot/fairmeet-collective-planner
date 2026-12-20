import * as React from "react";
import * as TogglePrimitive from "@radix-ui/react-toggle";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const toggleVariants = cva(
  "state-layer focus-ring inline-flex items-center justify-center gap-2 rounded-small text-label-large text-on-surface-variant transition-colors duration-150 ease-standard disabled:pointer-events-none disabled:text-on-surface/38 data-[state=on]:bg-secondary-container data-[state=on]:text-on-secondary-container [&_svg]:size-[18px]",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-outline-variant bg-transparent data-[state=on]:border-transparent",
      },
      size: {
        default: "h-8 px-4",
        sm: "h-8 px-3",
        lg: "h-10 px-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const Toggle = React.forwardRef<
  React.ElementRef<typeof TogglePrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TogglePrimitive.Root ref={ref} className={cn(toggleVariants({ variant, size, className }))} {...props} />
));

Toggle.displayName = TogglePrimitive.Root.displayName;

export { Toggle, toggleVariants };

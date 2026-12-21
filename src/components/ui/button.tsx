import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/*
 * Material 3 common buttons (https://m3.material.io/components/buttons):
 * fully rounded, 40px tall, label-large text, 18px icons, a state layer for
 * hover/focus/press, and Material's disabled treatment (on-surface at 12%
 * for the container and 38% for the content).
 *
 * M3 Expressive: the round corners spring to a squarer shape while the
 * button is pressed (shape-morph). Radii are set in pixels, half of each
 * size's height, so the change animates smoothly from round.
 *
 * Variants:
 * - default      filled button (highest emphasis)
 * - tonal        filled tonal button (secondary container)
 * - secondary    same as tonal, kept for older call sites
 * - elevated     elevated button
 * - outline      outlined button
 * - text         text button (primary colour)
 * - ghost        neutral text or icon button (on-surface-variant)
 * - destructive  filled button in the error colour
 * - link         inline text link
 */
const buttonVariants = cva(
  "state-layer focus-ring shape-morph inline-flex items-center justify-center gap-2 whitespace-nowrap text-label-large disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-on-primary hover:shadow-elevation-1 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
        tonal:
          "bg-secondary-container text-on-secondary-container hover:shadow-elevation-1 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
        secondary:
          "bg-secondary-container text-on-secondary-container hover:shadow-elevation-1 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
        elevated:
          "bg-surface-container-low text-primary shadow-elevation-1 hover:shadow-elevation-2 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
        outline:
          "border border-outline bg-transparent text-primary disabled:border-on-surface/12 disabled:text-on-surface/38",
        text: "bg-transparent text-primary disabled:text-on-surface/38",
        ghost: "bg-transparent text-on-surface-variant disabled:text-on-surface/38",
        destructive:
          "bg-error text-on-error hover:shadow-elevation-1 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none",
        link: "!rounded-extra-small text-primary underline-offset-4 before:hidden hover:underline disabled:text-on-surface/38",
      },
      size: {
        default: "h-10 rounded-[20px] px-6 active:rounded-small has-[>svg]:px-4",
        sm: "h-8 rounded-[16px] px-4 active:rounded-small has-[>svg]:px-3",
        lg: "h-14 rounded-[28px] px-8 text-title-medium active:rounded-large has-[>svg]:px-6",
        icon: "h-10 w-10 shrink-0 rounded-[20px] active:rounded-medium [&_svg]:size-6",
      },
    },
    compoundVariants: [
      { variant: "text", size: "default", className: "px-3 has-[>svg]:px-3" },
      { variant: "ghost", size: "default", className: "px-3 has-[>svg]:px-3" },
      { variant: "link", className: "h-auto px-0 has-[>svg]:px-0" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

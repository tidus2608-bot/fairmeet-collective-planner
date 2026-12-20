import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1 rounded-small border px-2 text-label-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary-container text-on-primary-container",
        secondary: "border-transparent bg-secondary-container text-on-secondary-container",
        destructive: "border-transparent bg-error-container text-on-error-container",
        outline: "border-outline-variant text-on-surface-variant",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };

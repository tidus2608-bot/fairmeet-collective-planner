import * as React from "react";

import { cn } from "@/lib/utils";

/*
 * Material 3 outlined text field (https://m3.material.io/components/text-fields):
 * 56px tall, extra-small (4px) corners, outline border that turns into a
 * 2px primary border on focus, body-large text. Labels sit above the field
 * (the <Label> component) rather than floating inside it.
 */
export const textFieldClasses =
  "w-full rounded-extra-small border border-outline bg-transparent px-4 text-body-large text-on-surface caret-primary transition-[border-color,box-shadow] duration-150 ease-standard placeholder:text-on-surface-variant hover:border-on-surface focus-visible:border-primary focus-visible:shadow-[inset_0_0_0_1px_var(--md-sys-color-primary)] focus-visible:outline-none aria-[invalid=true]:border-error disabled:cursor-not-allowed disabled:border-on-surface/12 disabled:text-on-surface/38";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-14 py-2 file:border-0 file:bg-transparent file:text-label-large file:text-on-surface",
          textFieldClasses,
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };

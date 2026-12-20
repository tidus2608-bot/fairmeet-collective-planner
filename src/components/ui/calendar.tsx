import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "flex flex-col sm:flex-row gap-2",
        month: "flex flex-col gap-4",
        month_caption: "flex h-10 items-center justify-center relative w-full",
        caption_label: "text-title-small text-on-surface-variant",
        nav: "flex items-center gap-1",
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "absolute left-0 top-0",
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "absolute right-0 top-0",
        ),
        month_grid: "w-full border-collapse space-y-1",
        weekdays: "flex",
        weekday: "w-10 text-body-large text-on-surface",
        week: "flex w-full mt-2",
        day: "relative p-0 text-center text-body-large focus-within:relative focus-within:z-20",
        day_button: "state-layer focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full text-body-large text-on-surface",
        range_start: "day-range-start",
        range_end: "day-range-end",
        selected: "[&>button]:bg-primary [&>button]:text-on-primary",
        today: "[&>button]:border [&>button]:border-primary [&>button]:text-primary",
        outside: "day-outside [&>button]:text-on-surface-variant/60",
        disabled: "[&>button]:text-on-surface/38",
        range_middle: "bg-secondary-container [&>button]:bg-transparent [&>button]:text-on-secondary-container",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left"
            ? <ChevronLeft className="h-6 w-6" />
            : <ChevronRight className="h-6 w-6" />,
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };

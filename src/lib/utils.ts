import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/*
 * tailwind-merge has to know the Material 3 utilities defined in index.css.
 * Without this it reads "text-title-large" as a text colour and drops it when
 * a colour class such as "text-on-primary" comes later.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      borderRadius: ["extra-small", "small", "medium", "large", "extra-large"],
    },
    classGroups: {
      "font-size": [
        {
          text: [
            "display-large",
            "display-medium",
            "display-small",
            "headline-large",
            "headline-medium",
            "headline-small",
            "title-large",
            "title-medium",
            "title-small",
            "body-large",
            "body-medium",
            "body-small",
            "label-large",
            "label-medium",
            "label-small",
          ],
        },
      ],
      shadow: [{ shadow: ["elevation-1", "elevation-2", "elevation-3", "elevation-4", "elevation-5"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

import { cn } from "@/lib/utils";
import { it, expect } from "vitest";
it("merges", () => {
  expect(cn("text-label-large text-on-primary", "text-sm")).toBe("text-on-primary text-sm");
  expect(cn("text-label-large", "text-on-primary")).toBe("text-label-large text-on-primary");
  expect(cn("rounded-medium", "rounded-lg")).toBe("rounded-lg");
  expect(cn("shadow-elevation-1", "shadow-none")).toBe("shadow-none");
});

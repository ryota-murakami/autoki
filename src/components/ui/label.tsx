import { type LabelHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Accessible form label. @example <Label htmlFor="title">Title</Label> */
export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("text-sm font-medium text-slate-700 dark:text-slate-200", className)}
      {...props}
    />
  );
}

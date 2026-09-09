import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind class names without conflicting utilities. @example cn("px-2", isActive && "bg-blue-500") */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

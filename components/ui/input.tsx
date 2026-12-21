import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "focus-ring min-h-11 w-full rounded-md border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted focus:border-forest",
        className,
      )}
      {...props}
    />
  );
}

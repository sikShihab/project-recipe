import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "focus-ring min-h-28 w-full resize-y rounded-md border border-line bg-surface px-3.5 py-3 text-sm text-ink placeholder:text-muted focus:border-forest",
        className,
      )}
      {...props}
    />
  );
}

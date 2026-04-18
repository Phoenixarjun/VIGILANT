import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "destructive" | "outline" | null | undefined;
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  let variantStyles = "border-transparent bg-[var(--color-brand-accent)] text-[var(--text-primary)] shadow";

  if (variant === "secondary") variantStyles = "border-transparent bg-[var(--bg-hover)] text-[var(--text-secondary)]";
  if (variant === "destructive") variantStyles = "border-transparent bg-[var(--color-status-error)] text-[var(--text-primary)] shadow";
  if (variant === "outline") variantStyles = "text-[var(--text-primary)] border-[var(--border)]";

  return (
    <div 
      className={cn(
        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-accent)] focus:ring-offset-2", 
        variantStyles, 
        className
      )} 
      {...props} 
    />
  )
}

export { Badge }

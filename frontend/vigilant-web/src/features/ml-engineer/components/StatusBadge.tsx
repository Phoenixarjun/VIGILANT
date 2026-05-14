import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: "STABLE" | "WARNING" | "CRITICAL";
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  let variant: "secondary" | "destructive" | "outline" | "default" = "default";
  let label = status;

  if (status === "STABLE") {
    variant = "outline";
  } else if (status === "WARNING") {
    variant = "secondary";
  } else if (status === "CRITICAL") {
    variant = "destructive";
  }

  return (
    <Badge variant={variant} className={cn("px-2 py-1", className)}>
      {label}
    </Badge>
  );
}

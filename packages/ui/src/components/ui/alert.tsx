import * as React from "react";
import { cn } from "../../utils";

export const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & {
    tone?: "info" | "error" | "success" | "warning";
  }
>(({ className, tone = "info", ...props }, ref) => (
    <div
      ref={ref}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md border bg-card px-4 py-3 text-sm",
        tone === "error" && "border-destructive text-destructive",
        tone === "success" && "border-primary bg-primary-soft text-primary",
        tone === "warning" &&
          "border-status-scheduled-text bg-status-scheduled-bg text-status-scheduled-text",
        className
      )}
      {...props}
    />
  ));
Alert.displayName = "Alert";

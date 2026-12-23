// components/ui/Spinner.tsx
import React from "react";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  message?: string;
  fullscreen?: boolean;
}

const Spinner: React.FC<SpinnerProps> = ({
  size = "md",
  message,
  fullscreen = false,
}) => {
  const sizeClasses = {
    sm: "w-4 h-4 border-2",
    md: "w-8 h-8 border-4", // ⚡ fixed: `border-3` isn’t valid in Tailwind
    lg: "w-12 h-12 border-4",
  };

  const spinnerElement = (
    <div
      className={cn(
        "rounded-full border-primary border-t-transparent animate-spin",
        sizeClasses[size]
      )}
    />
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-background/80 z-50">
        <Building2 className="mb-4 h-10 w-10 text-primary" aria-hidden />
        {spinnerElement}
        {message && (
          <p className="mt-4 text-sm text-muted-foreground">{message}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {spinnerElement}
      {message && (
        <span className="text-sm text-muted-foreground">{message}</span>
      )}
    </div>
  );
};

export default Spinner;

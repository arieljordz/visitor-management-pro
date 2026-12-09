import * as React from "react";
import { DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * A DialogContent that is a centred modal from `md` up and a bottom sheet on
 * phones (pinned to the bottom edge, scrolls inside, clears the home bar).
 * `fullScreen` makes the phone sheet take the whole screen (camera scanner).
 * Pure CSS (max-md: variants), so there is no desktop flash on first render.
 */
const sheetClasses = cn(
  "max-md:left-0 max-md:right-0 max-md:top-auto max-md:bottom-0 max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0",
  "max-md:max-h-[calc(100dvh-env(safe-area-inset-top))] max-md:overflow-y-auto max-md:rounded-b-none max-md:rounded-t-xl",
  "max-md:px-4 max-md:pt-6 max-md:pb-[max(1.5rem,env(safe-area-inset-bottom))]",
  // Slide up from the bottom instead of zooming in from the centre.
  "max-md:data-[state=open]:slide-in-from-bottom max-md:data-[state=closed]:slide-out-to-bottom",
  "max-md:data-[state=open]:slide-in-from-left-0 max-md:data-[state=closed]:slide-out-to-left-0",
  "max-md:data-[state=open]:zoom-in-100 max-md:data-[state=closed]:zoom-out-100",
);

const ResponsiveDialogContent = React.forwardRef<
  React.ElementRef<typeof DialogContent>,
  React.ComponentPropsWithoutRef<typeof DialogContent> & { fullScreen?: boolean }
>(({ className, fullScreen, ...props }, ref) => (
  <DialogContent
    ref={ref}
    className={cn(
      "max-h-[90dvh] overflow-y-auto",
      sheetClasses,
      fullScreen && "max-md:h-dvh max-md:max-h-none max-md:rounded-none max-md:pt-[max(1.5rem,env(safe-area-inset-top))]",
      className,
    )}
    {...props}
  />
));
ResponsiveDialogContent.displayName = "ResponsiveDialogContent";

export { ResponsiveDialogContent };

import React from "react";
import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";

/** The column beside the fixed sidebar: offsets itself by the sidebar's width, or the tab bar's height on phones. */
const ContentWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isMobile, expanded } = useSidebar();

  return (
    <div
      className={cn(
        "flex min-h-dvh min-w-0 flex-1 flex-col transition-[margin] duration-300 ease-in-out",
        // On phones, leave room for the fixed tab bar.
        isMobile ? "pb-[calc(4rem+env(safe-area-inset-bottom))]" : expanded ? "ml-60" : "ml-16",
      )}
    >
      {children}
    </div>
  );
};

export default ContentWrapper;

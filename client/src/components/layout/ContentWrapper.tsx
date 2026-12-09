import React from "react";
import { useSidebar } from "@/contexts/SidebarContext";
import { cn } from "@/lib/utils";

/** The column beside the fixed sidebar: offsets itself by the sidebar's width (none on phones). */
const ContentWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isMobile, expanded } = useSidebar();

  return (
    <div
      className={cn(
        "flex min-h-dvh min-w-0 flex-1 flex-col transition-[margin] duration-300 ease-smooth",
        isMobile ? "ml-0" : expanded ? "ml-64" : "ml-16",
      )}
    >
      {children}
    </div>
  );
};

export default ContentWrapper;

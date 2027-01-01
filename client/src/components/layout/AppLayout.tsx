import React from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { useIsMobile } from "@/hooks/useMobile";
import ServerNotice from "@/components/common/ServerNotice";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Footer from "./Footer";
import ContentWrapper from "./ContentWrapper";
import MobileNav from "./MobileNav";

// ---------------- Layout ----------------
const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  // The badge print view fills the page by itself.
  const bare = pathname.startsWith("/visits/") && pathname.replace(/\/$/, "").endsWith("/badge");

  if (!isAuthenticated || bare) {
    // Auth pages (login, password reset, invite) have no sidebar/footer
    return (
      <>
        <ServerNotice topOfPage />
        {children}
      </>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-dvh bg-background">
        {isMobile ? <MobileNav /> : <Sidebar />}
        {/* min-w-0 (in ContentWrapper): a wide table scrolls inside its card instead of widening the page. */}
        <ContentWrapper>
          <Header />
          <ServerNotice />
          <main className="mx-auto w-full max-w-[110rem] flex-1 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">{children}</main>
          <Footer />
        </ContentWrapper>
      </div>
    </SidebarProvider>
  );
};

export default AppLayout;

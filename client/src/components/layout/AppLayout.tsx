import React from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { SidebarProvider } from "@/contexts/SidebarContext";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Footer from "./Footer";
import ContentWrapper from "./ContentWrapper";
// ---------------- Layout ----------------
const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  // The badge print view fills the page by itself.
  const bare = pathname.startsWith("/visits/") && pathname.replace(/\/$/, "").endsWith("/badge");

  if (!isAuthenticated || bare) {
    return <>{children}</>; // Auth pages (login, password reset, invite) have no sidebar/footer
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex bg-background">
        <Sidebar />
        {/* min-w-0: a wide table scrolls inside its card instead of widening the page. */}
        <div className="flex min-w-0 flex-col flex-1 transition-all duration-300 ease-smooth">
          <ContentWrapper>
            <Header />
            <main className="flex-1 pb-8">{children}</main>
          </ContentWrapper>
          <Footer />
        </div>
      </div>
    </SidebarProvider>
  );
};

export default AppLayout;

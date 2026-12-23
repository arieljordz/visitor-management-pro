import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Download, LogOut, Menu, Settings, UserCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { useInstallApp } from "@/hooks/useInstallApp";
import ThemeToggle from "@/components/common/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ActionConfirmModal from "@/components/ui/ActionConfirmModal";

const Header: React.FC = () => {
  const { logout, user } = useAuth();
  const { toggle, isMobile, expanded } = useSidebar();
  const navigate = useNavigate();
  const { canInstall, install } = useInstallApp();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const handleLogout = async () => {
    setIsConfirmOpen(false);
    await logout();
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-background pt-[env(safe-area-inset-top)] max-md:bg-card [@media(max-height:480px)]:static">
      <div className="flex h-14 items-center md:h-16 justify-between gap-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          {/* Phones have no sidebar: show the brand here; pages are in the bottom tab bar. */}
          {isMobile ? (
            <span className="flex min-w-0 items-center gap-2.5 pl-2 font-display text-lg font-semibold">
              <Building2 className="h-6 w-6 shrink-0 text-primary" aria-hidden />
              <span className="truncate">VMS Pro</span>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
              aria-controls="app-sidebar"
              aria-expanded={expanded}
            >
              <Menu className="!size-5" />
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1 md:gap-2">
          <ThemeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Account menu">
                <UserCircle className="!size-6" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-[calc(100vw-1rem)]">
              {user && (
                <>
                  <DropdownMenuLabel className="font-normal">
                    <div className="truncate font-medium">{user.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem className="min-h-11 md:min-h-0" onClick={() => navigate("/settings")}>
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              {canInstall && (
                <DropdownMenuItem className="min-h-11 md:min-h-0" onClick={install}>
                  <Download className="mr-2 h-4 w-4" />
                  Install app
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-11 text-destructive md:min-h-0"
                onClick={() => setIsConfirmOpen(true)}
              >
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <ActionConfirmModal
        isOpen={isConfirmOpen}
        type="logout"
        message="Are you sure you want to logout?"
        onConfirm={handleLogout}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </header>
  );
};

export default Header;

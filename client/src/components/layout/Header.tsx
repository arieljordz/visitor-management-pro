import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, LogOut, Menu, Moon, Settings, Sun, UserCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { useTheme } from "@/contexts/ThemeContext";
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

// 44px tap targets on phones, the compact size from md up.
const iconButton = "h-11 w-11 p-0 md:h-9 md:w-9 text-admin-header-foreground hover:bg-muted";

const Header: React.FC = () => {
  const { logout, user } = useAuth();
  const { toggle, isMobile, mobileOpen, expanded } = useSidebar();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const handleLogout = async () => {
    setIsConfirmOpen(false);
    await logout();
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-admin-header pt-[env(safe-area-inset-top)] shadow-sm">
      <div className="flex h-16 items-center justify-between gap-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            onClick={toggle}
            aria-label={isMobile ? "Open menu" : expanded ? "Collapse sidebar" : "Expand sidebar"}
            aria-controls="app-sidebar"
            aria-expanded={isMobile ? mobileOpen : expanded}
            className={iconButton}
          >
            <Menu className="h-5 w-5 md:h-4 md:w-4" />
          </Button>
          {/* The sidebar (and its brand) is hidden on phones. */}
          {isMobile && (
            <span className="flex min-w-0 items-center gap-2 font-semibold text-admin-header-foreground">
              <Building2 className="h-6 w-6 shrink-0 text-indigo-600" aria-hidden />
              <span className="truncate">VMS Pro</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 md:gap-2">
          <Button variant="ghost" onClick={toggleTheme} aria-label="Toggle theme" className={iconButton}>
            {theme === "dark" ? <Sun className="h-5 w-5 md:h-4 md:w-4" /> : <Moon className="h-5 w-5 md:h-4 md:w-4" />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" aria-label="Account menu" className={iconButton}>
                <UserCircle className="h-6 w-6" />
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

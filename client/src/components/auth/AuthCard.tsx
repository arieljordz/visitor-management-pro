// components/auth/AuthCard.tsx
import React from "react";
import { Building2 } from "lucide-react";
import BuildingArt from "@/components/auth/BuildingArt";
import InstallButton from "@/components/common/InstallButton";
import ThemeToggle from "@/components/common/ThemeToggle";

interface AuthCardProps {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Layout of every signed-out page: a brand panel beside the form from lg up, and
 * a short brand header above it on smaller screens. The panel is night-time in
 * both themes (`dark` switches its tokens).
 */
const AuthCard: React.FC<AuthCardProps> = ({ title, description, children, footer }) => (
  <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
    <div className="dark flex shrink-0 justify-between gap-4 overflow-hidden border-b bg-background pl-[max(1.5rem,env(safe-area-inset-left))] pr-6 pt-[max(1.5rem,env(safe-area-inset-top))] text-foreground lg:w-[52%] lg:flex-col lg:border-b-0 lg:border-r lg:px-14 lg:pt-12 [@media(max-height:480px)]:max-lg:hidden">
      <div className="flex min-w-0 flex-col gap-8 pb-6 lg:gap-[12vh] lg:pb-0">
        <div className="flex items-center gap-3 font-display text-lg font-semibold lg:text-xl">
          <Building2 className="h-6 w-6 shrink-0 text-live lg:h-7 lg:w-7" aria-hidden />
          VMS Pro
        </div>
        <p className="max-w-[30rem] text-balance font-display text-2xl font-semibold leading-tight tracking-tight lg:text-5xl lg:leading-[1.08]">
          Know who is in the building.
        </p>
      </div>
      <BuildingArt className="block w-40 shrink-0 self-end sm:w-48 lg:h-auto lg:max-h-[48vh] lg:w-full lg:max-w-[30rem] lg:shrink lg:self-start" />
    </div>

    <main className="flex min-w-0 flex-1 flex-col px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:px-8">
      <div className="flex items-center justify-end gap-1 md:gap-2">
        <InstallButton />
        <ThemeToggle />
      </div>
      {/* A page with an expandable panel (test accounts) holds its position, so opening it does not move the row. */}
      <div className="flex flex-1 justify-center lg:items-center lg:has-[details]:items-start lg:has-[details]:pt-[max(1rem,calc(50vh-17.5rem))]">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <h1 className="text-[1.75rem] font-semibold leading-tight lg:text-3xl">{title}</h1>
            {description && <p className="mt-2 text-muted-foreground">{description}</p>}
          </div>
          {children}
          {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
    </main>
  </div>
);

export default AuthCard;

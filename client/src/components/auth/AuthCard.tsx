// components/auth/AuthCard.tsx
import React from "react";
import { Building2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AuthCardProps {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Centered card used by every signed-out page. */
const AuthCard: React.FC<AuthCardProps> = ({ title, description, children, footer }) => (
  <div className="flex min-h-screen items-center justify-center bg-background p-4">
    <div className="w-full max-w-md space-y-6">
      <div className="flex items-center justify-center gap-2 text-lg font-semibold">
        <Building2 className="h-6 w-6 text-primary" aria-hidden />
        Visitor Management Pro
      </div>
      <Card>
        <CardHeader className="text-center">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        </CardContent>
      </Card>
    </div>
  </div>
);

export default AuthCard;

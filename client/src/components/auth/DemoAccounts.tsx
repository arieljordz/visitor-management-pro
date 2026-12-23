// components/auth/DemoAccounts.tsx
import React from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEMO_ACCOUNTS, type DemoAccount } from "@/config";

interface DemoAccountsProps {
  onSignIn: (account: DemoAccount) => void;
  disabled: boolean;
}

/** Shared test accounts below the login form. Shows nothing when DEMO_ACCOUNTS is empty. */
const DemoAccounts: React.FC<DemoAccountsProps> = ({ onSignIn, disabled }) => {
  if (DEMO_ACCOUNTS.length === 0) return null;

  return (
    <details className="group border-t pt-4 text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md font-medium ring-offset-background hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
        Just exploring? Use a test account
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <p className="mt-2 text-muted-foreground">Everyone shares these accounts, so don't enter personal details.</p>
      <ul className="mt-2 divide-y">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.email} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-medium">{account.role}</p>
              <p className="text-muted-foreground">
                <span className="sr-only">Email: </span>
                {account.email}
              </p>
              <p className="text-muted-foreground">
                Password: <span className="font-mono text-foreground">{account.password}</span>
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0"
              aria-label={`Sign in as ${account.role}`}
              disabled={disabled}
              onClick={() => onSignIn(account)}
            >
              Sign in
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
};

export default DemoAccounts;

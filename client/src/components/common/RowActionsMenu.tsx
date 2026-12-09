import React from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface RowAction {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

/** The "⋯" menu on a mobile card: secondary row actions with 44px targets. */
const RowActionsMenu: React.FC<{ label: string; actions: RowAction[] }> = ({ label, actions }) => {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={label}>
          <MoreHorizontal className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map(({ label: text, icon: Icon, onSelect, destructive, disabled }) => (
          <DropdownMenuItem
            key={text}
            disabled={disabled}
            onSelect={onSelect}
            className={`min-h-11 ${destructive ? "text-destructive" : ""}`}
          >
            {Icon && <Icon className="mr-2 h-4 w-4" />}
            {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default RowActionsMenu;

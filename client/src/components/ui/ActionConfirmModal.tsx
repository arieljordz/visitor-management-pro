import React from "react";
import { Check, Trash, LogOut, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

type ActionType = "logout" | "delete" | "archive" | "custom";

interface ActionConfirmModalProps {
  isOpen: boolean;
  type?: ActionType;
  message: string;
  confirmText?: string; // optional override
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  title?: string;
}

const actionConfig = {
  logout: { variant: "default", icon: LogOut, defaultText: "Logout", defaultTitle: "Logout Confirmation" },
  delete: { variant: "destructive", icon: Trash, defaultText: "Delete", defaultTitle: "Delete Confirmation" },
  archive: { variant: "default", icon: Archive, defaultText: "Archive", defaultTitle: "Archive Confirmation" },
  custom: { variant: "default", icon: Check, defaultText: "Confirm", defaultTitle: "Confirmation" },
} as const;

const ActionConfirmModal: React.FC<ActionConfirmModalProps> = ({
  isOpen,
  type = "custom",
  message,
  confirmText,
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  title,
}) => {
  const { variant, icon: Icon, defaultText, defaultTitle } = actionConfig[type];

  return (
    <Dialog open={isOpen} onOpenChange={onCancel}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex justify-between items-center">
          <DialogTitle>{title || defaultTitle}</DialogTitle>
        </DialogHeader>

        <div className="mt-2 text-muted-foreground">{message}</div>

        <DialogFooter className="mt-6">
          <Button variant="outline" onClick={onCancel}>
            {cancelText}
          </Button>
          <Button variant={variant} onClick={onConfirm}>
            <Icon className="h-4 w-4" />
            <span>{confirmText || defaultText}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ActionConfirmModal;

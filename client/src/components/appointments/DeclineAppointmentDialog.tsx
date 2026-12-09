// components/appointments/DeclineAppointmentDialog.tsx
// Asks for an optional reason, which is included in the email to whoever booked it.
import React, { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const MAX_REASON = 300;

interface DeclineAppointmentDialogProps {
  isOpen: boolean;
  /** e.g. "Jane Doe on Thu, Dec 10, 9:00 AM" */
  summary?: string;
  onConfirm: (reason?: string) => void | Promise<void>;
  onCancel: () => void;
}

const DeclineAppointmentDialog: React.FC<DeclineAppointmentDialogProps> = ({ isOpen, summary, onConfirm, onCancel }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) setReason("");
  }, [isOpen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onConfirm(reason.trim() || undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <ResponsiveDialogContent className="sm:max-w-md">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Decline appointment</DialogTitle>
            <DialogDescription>
              {summary ? `${summary}. ` : ""}Whoever booked it will be told by email.
            </DialogDescription>
          </DialogHeader>

          <div className="my-4 space-y-2">
            <Label htmlFor="decline-reason">Reason (optional)</Label>
            <Textarea
              id="decline-reason"
              value={reason}
              maxLength={MAX_REASON}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. I'm out of the office that day"
              rows={3}
            />
            <p className="text-right text-xs text-muted-foreground">
              {reason.length}/{MAX_REASON}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Keep it
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <X className="mr-1 h-4 w-4" />}
              Decline
            </Button>
          </DialogFooter>
        </form>
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default DeclineAppointmentDialog;

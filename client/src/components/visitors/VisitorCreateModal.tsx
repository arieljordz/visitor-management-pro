// VisitorCreateModal.tsx
import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { Form } from "@/components/ui/form";
import VisitorFields from "@/components/visitors/VisitorFields";
import { emptyVisitor, visitorSchema, type VisitorFormValues } from "@/lib/validation";
import type { Visitor } from "@/types/visitor.types";

interface VisitorCreateModalProps {
  isOpen: boolean;
  editingVisitor: Visitor | null;
  onCancel: () => void;
  /** Blank optional fields are sent as "": not given on create, cleared on edit. */
  onSave: (data: Partial<Visitor>) => void | Promise<void>;
}

const toFormValues = (v: Visitor): VisitorFormValues => ({
  firstname: v.firstname ?? "",
  middlename: v.middlename ?? "",
  lastname: v.lastname ?? "",
  email: v.email ?? "",
  phone: v.phone ?? "",
  address: v.address ?? "",
  company: v.company ?? "",
});

const VisitorCreateModal: React.FC<VisitorCreateModalProps> = ({ isOpen, editingVisitor, onCancel, onSave }) => {
  const form = useForm<VisitorFormValues>({ resolver: zodResolver(visitorSchema), defaultValues: emptyVisitor });
  const submitting = form.formState.isSubmitting;

  // Prefill on open
  useEffect(() => {
    if (isOpen) form.reset(editingVisitor ? toFormValues(editingVisitor) : emptyVisitor);
  }, [isOpen, editingVisitor, form]);

  return (
    <Dialog open={isOpen} onOpenChange={onCancel}>
      <ResponsiveDialogContent
        className="sm:max-w-lg"
        onInteractOutside={(e) => e.preventDefault()} // prevent accidental close
      >
        <DialogHeader>
          <DialogTitle>{editingVisitor ? "Edit Visitor" : "Create New Visitor"}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit((values) => onSave(values as Partial<Visitor>))} className="space-y-4" noValidate>
            <VisitorFields autoFocus />

            <DialogFooter className="mt-6">
              <Button variant="outline" type="button" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit" className="gap-2" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{editingVisitor ? "Update" : "Save"}</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default VisitorCreateModal;

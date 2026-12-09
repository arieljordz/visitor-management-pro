// components/users/UserCreateModal.tsx
// Invite a new user, or edit an existing one's name, email and role.
import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { emailField, nameField } from "@/lib/validation";
import { ROLE_LABELS, USER_ROLES, type User } from "@/types/user.types";
import type { InviteInput } from "@/services/users.service";

const schema = z.object({
  name: nameField,
  email: emailField,
  role: z.enum(USER_ROLES, { required_error: "Choose a role" }),
});

interface UserCreateModalProps {
  isOpen: boolean;
  editingUser: User | null;
  /** The signed-in user cannot change their own role. */
  currentUserId?: string;
  onCancel: () => void;
  onSave: (data: InviteInput) => Promise<void>;
}

const empty = { name: "", email: "", role: "host" as const };

const UserCreateModal: React.FC<UserCreateModalProps> = ({ isOpen, editingUser, currentUserId, onCancel, onSave }) => {
  const form = useForm<InviteInput>({ resolver: zodResolver(schema), defaultValues: empty });
  const submitting = form.formState.isSubmitting;
  const isSelf = !!editingUser && editingUser.id === currentUserId;

  useEffect(() => {
    if (!isOpen) return;
    form.reset(editingUser ? { name: editingUser.name, email: editingUser.email, role: editingUser.role } : empty);
  }, [isOpen, editingUser, form]);

  const submit = async (values: InviteInput) => {
    // Send only what changed when editing.
    const payload = editingUser
      ? (Object.fromEntries(
          Object.entries(values).filter(([k, v]) => editingUser[k as keyof InviteInput] !== v),
        ) as InviteInput)
      : values;
    if (editingUser && Object.keys(payload).length === 0) return onCancel();
    try {
      await onSave(payload);
    } catch {
      // The hook shows the error; keep the dialog open.
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <ResponsiveDialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{editingUser ? "Edit user" : "Invite user"}</DialogTitle>
          {!editingUser && (
            <DialogDescription>
              They'll get an email with a link to set their password. The link is valid for 72 hours.
            </DialogDescription>
          )}
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input placeholder="Jane Doe" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="jane@company.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={isSelf}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select role" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {USER_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {isSelf && <p className="text-xs text-muted-foreground">You can't change your own role.</p>}
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="mt-6 gap-2">
              <Button variant="outline" type="button" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : editingUser ? (
                  <Save className="mr-2 h-4 w-4" />
                ) : (
                  <Send className="mr-2 h-4 w-4" />
                )}
                {editingUser ? "Save changes" : "Send invite"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default UserCreateModal;

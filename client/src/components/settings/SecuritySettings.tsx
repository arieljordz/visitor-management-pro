import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { faShieldAlt } from "@fortawesome/free-solid-svg-icons";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import AdminCard from "../ui/AdminCard";
import { Button } from "../ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "../ui/form";
import PasswordInput from "@/components/auth/PasswordInput";
import usersService from "@/services/users.service";
import { PASSWORD_HINT, newPasswordField } from "@/lib/validation";
import { ApiError, errorMessage } from "@/lib/api";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: newPasswordField,
    confirmNewPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "Choose a password different from the current one",
    path: ["newPassword"],
  });
type Values = z.infer<typeof schema>;

const fields: { name: keyof Values; label: string; autoComplete: string; hint?: string }[] = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password", hint: PASSWORD_HINT },
  { name: "confirmNewPassword", label: "Confirm new password", autoComplete: "new-password" },
];

const SecuritySettings: React.FC = () => {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmNewPassword: "" },
  });

  const onSubmit = async (values: Values) => {
    try {
      await usersService.changePassword(values as Required<Values>);
      form.reset();
      toast.success("Password changed. Other sessions were signed out.");
    } catch (err) {
      // Show server field errors (e.g. a wrong current password) next to the field.
      const fieldErrors = err instanceof ApiError ? err.errors ?? [] : [];
      fieldErrors.forEach((e) => {
        if (e.field in values) form.setError(e.field as keyof Values, { message: e.message });
      });
      toast.error(errorMessage(err, "Could not change your password."));
    }
  };

  return (
    <AdminCard title="Password" icon={faShieldAlt}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {fields.map(({ name, label, autoComplete, hint }) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete={autoComplete} {...field} />
                  </FormControl>
                  {hint && <FormDescription>{hint}</FormDescription>}
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Update password
          </Button>
        </form>
      </Form>
    </AdminCard>
  );
};

export default SecuritySettings;

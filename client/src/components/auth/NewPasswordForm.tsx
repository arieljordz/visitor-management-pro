// components/auth/NewPasswordForm.tsx
// "Choose a password" form shared by the reset-password and accept-invite pages.
import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import PasswordInput from "@/components/auth/PasswordInput";
import { PASSWORD_HINT, newPasswordSchema } from "@/lib/validation";
import type { z } from "zod";

type Values = z.infer<typeof newPasswordSchema>;

interface NewPasswordFormProps {
  submitLabel: string;
  onSubmit: (password: string) => Promise<void>;
  /** Hidden username field so password managers save the right account. */
  username?: string;
}

const NewPasswordForm: React.FC<NewPasswordFormProps> = ({ submitLabel, onSubmit, username }) => {
  const form = useForm<Values>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const submitting = form.formState.isSubmitting;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((v) => onSubmit(v.password))} className="space-y-4">
        {username && (
          <input type="email" name="username" autoComplete="username" value={username} readOnly hidden />
        )}
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" autoFocus {...field} />
              </FormControl>
              <FormDescription>{PASSWORD_HINT}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </form>
    </Form>
  );
};

export default NewPasswordForm;

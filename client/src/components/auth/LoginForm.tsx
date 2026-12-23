// components/auth/LoginForm.tsx
import React from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import DemoAccounts from "@/components/auth/DemoAccounts";
import PasswordInput from "@/components/auth/PasswordInput";
import type { DemoAccount } from "@/config";
import { emailField } from "@/lib/validation";
import type { LoginRequest } from "@/types/auth.types";

const schema = z.object({
  email: emailField,
  password: z.string().min(1, "Password is required"),
});
type LoginValues = z.infer<typeof schema>;

const LoginForm: React.FC = () => {
  const { login, error, clearError } = useAuth();
  const form = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const submitting = form.formState.isSubmitting;

  const onSubmit = async (values: LoginValues) => {
    try {
      await login(values as LoginRequest);
    } catch {
      // The error message is shown from the auth context.
    }
  };

  // Fills in and submits this form, so a test account signs in exactly like a typed one.
  const signInAsDemo = ({ email, password }: DemoAccount) => {
    form.reset({ email, password });
    void form.handleSubmit(onSubmit)();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} onChange={() => error && clearError()} className="space-y-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email address</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="username" placeholder="you@company.com" autoFocus {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>Password</FormLabel>
                <Link to="/forgot-password" className="text-sm text-primary hover:underline">
                  Forgot your password?
                </Link>
              </div>
              <FormControl>
                <PasswordInput autoComplete="current-password" placeholder="Enter your password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {error && (
          <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? <Loader2 className="animate-spin" /> : <LogIn aria-hidden />}
          {submitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>
      <p className="border-t pt-6 text-sm text-muted-foreground">
        Need an account? Ask your administrator to send you an invite.
      </p>
      <DemoAccounts onSignIn={signInAsDemo} disabled={submitting} />
    </Form>
  );
};

export default LoginForm;

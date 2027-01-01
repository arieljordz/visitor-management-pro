// components/backup/DownloadBackupForm.tsx
// Asks for the password and saves a backup on this device.
import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import PasswordInput from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { errorMessage } from "@/lib/api";
import backupService from "@/services/backup.service";

const schema = z.object({ password: z.string().min(1, "Enter your password") });
type Values = z.infer<typeof schema>;

interface Props {
  label: string;
  onDownloaded?: (fileName: string) => void;
}

const DownloadBackupForm: React.FC<Props> = ({ label, onDownloaded }) => {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "" } });

  const onSubmit = async ({ password }: Values) => {
    try {
      const name = await backupService.download(password);
      form.reset();
      toast.success("Backup downloaded.", { description: name });
      onDownloaded?.(name);
    } catch (err) {
      form.setError("password", { message: errorMessage(err, "Could not download a backup.") });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Your password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="current-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full sm:w-auto" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          {label}
        </Button>
      </form>
    </Form>
  );
};

export default DownloadBackupForm;

// components/backup/RestoreDialog.tsx
// The last step: type RESTORE, enter the password, then follow the restore to its end. It cannot
// be closed while it runs. The server does the work, so losing the connection does not stop it.
import React, { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, XCircle } from "lucide-react";
import PasswordInput from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import { ApiError, errorMessage } from "@/lib/api";
import { holdReload } from "@/lib/dataVersion";
import backupService, { type BackupStatus } from "@/services/backup.service";

const schema = z.object({
  confirm: z.string().refine((v): boolean => v === "RESTORE", "Type RESTORE in capital letters"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

type Step =
  | { name: "confirm" }
  | { name: "running"; status: BackupStatus | null }
  | { name: "ended"; ok: boolean; message: string };

const POLL_MS = 1000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const progressText = (status: BackupStatus | null) => {
  if (!status?.running) return "Sending the file…";
  if (status.phase === "ready") return "Putting the backup in place…";
  return status.done ? `Loaded ${status.done.toLocaleString()} of ${status.total.toLocaleString()} records` : "Checking the file…";
};

interface Props {
  file: File;
  open: boolean;
  onClose: () => void;
}

const RestoreDialog: React.FC<Props> = ({ file, open, onClose }) => {
  const [step, setStep] = useState<Step>({ name: "confirm" });
  const release = useRef<(() => void) | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { confirm: "", password: "" } });

  // Leaving the page lets go of the reload.
  useEffect(() => () => release.current?.(), []);

  const follow = async (ended: (status: BackupStatus) => boolean) => {
    for (;;) {
      const status = await backupService.status(); // waits by itself for a server that restarts
      if (ended(status) && status.last) return status.last;
      setStep({ name: "running", status });
      await wait(POLL_MS);
    }
  };

  const onSubmit = async ({ password }: Values) => {
    release.current = holdReload();
    setStep({ name: "running", status: null });
    try {
      const before = (await backupService.status()).last?.id;
      let id: string | undefined;
      try {
        id = await backupService.restore(file, password);
      } catch (err) {
        // No answer: the restore may have started all the same, so ask before saying it failed.
        if (!(err instanceof ApiError) || ![0, 502, 504].includes(err.status)) throw err;
        const status = await backupService.status();
        if (!status.running && status.last?.id === before) throw err;
      }
      const last = await follow((s) => !s.running && (id ? s.last?.id === id : s.last?.id !== before));
      setStep({ name: "ended", ok: last.ok, message: last.message });
      if (!last.ok) release.current();
    } catch (err) {
      release.current();
      const fields = err instanceof ApiError ? err.errors ?? [] : [];
      if (fields.some((e) => e.field === "body.password")) {
        setStep({ name: "confirm" });
        form.setError("password", { message: errorMessage(err) });
      } else {
        setStep({ name: "ended", ok: false, message: errorMessage(err, "The restore could not be started.") });
      }
    }
  };

  const close = () => {
    if (step.name === "running") return;
    if (step.name === "ended" && step.ok) return window.location.reload(); // nothing on screen is current any more
    form.reset();
    setStep({ name: "confirm" });
    onClose();
  };

  const running = step.name === "running";
  const status = running ? step.status : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      {/* While it runs there is no X; Escape and a click outside end up in close(), which ignores them. */}
      <ResponsiveDialogContent className={running ? "[&>button]:hidden" : undefined}>
        {step.name === "confirm" && (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Replace everything with this backup?</DialogTitle>
                <DialogDescription>
                  All current data is replaced, not merged. Nobody can make changes meanwhile, and everyone except admins
                  has to sign in again.
                </DialogDescription>
              </DialogHeader>
              <FormField
                control={form.control}
                name="confirm"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type RESTORE to confirm</FormLabel>
                    <FormControl>
                      <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} {...field} />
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
                    <FormLabel>Your password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="current-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive">
                  Restore
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}

        {running && (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle>Restoring the backup</DialogTitle>
              <DialogDescription>Keep this page open. It can take a few minutes.</DialogDescription>
            </DialogHeader>
            <Progress
              aria-label="Restore progress"
              value={status?.phase === "ready" ? 100 : status?.total ? (status.done / status.total) * 95 : 2}
            />
            <p role="status" className="text-sm text-muted-foreground">
              {progressText(status)}
            </p>
          </div>
        )}

        {step.name === "ended" && (
          <div className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {step.ok ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-destructive" aria-hidden />
                )}
                {step.ok ? "Backup restored" : "The backup was not restored"}
              </DialogTitle>
              <DialogDescription>
                {step.ok
                  ? "Everything is as it was when the backup was made. Other devices reload by themselves within about a minute."
                  : step.message}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={close}>{step.ok ? "Reload the app" : "Close"}</Button>
            </DialogFooter>
          </div>
        )}
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default RestoreDialog;

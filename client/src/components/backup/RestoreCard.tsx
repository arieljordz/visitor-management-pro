// components/backup/RestoreCard.tsx
// The steps before a restore: choose a file, compare, download the way back, confirm.
import React, { useRef, useState } from "react";
import { CheckCircle2, History, Loader2 } from "lucide-react";
import AdminCard from "@/components/ui/AdminCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSite } from "@/hooks/useSite";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import backupService, { MAX_UPLOAD_MB, type BackupCheck } from "@/services/backup.service";
import DownloadBackupForm from "./DownloadBackupForm";
import RestoreDialog from "./RestoreDialog";

const TABLE_LABELS: Record<string, string> = {
  sites: "Sites",
  users: "Users",
  visitors: "Visitors",
  appointments: "Appointments",
  visits: "Visits",
};

const StepTitle: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <h3 className="text-sm font-semibold">
    {n}. {children}
  </h3>
);

const RestoreCard: React.FC = () => {
  const { site } = useSite();
  const [file, setFile] = useState<File | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<BackupCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wayBack, setWayBack] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const latest = useRef(0);

  const choose = async (chosen: File | undefined) => {
    const turn = ++latest.current; // another file may be chosen while this one is checked
    setFile(chosen ?? null);
    setResult(null);
    setError(null);
    setWayBack(null);
    setChecking(false);
    if (!chosen) return;
    if (chosen.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`This file is larger than ${MAX_UPLOAD_MB} MB. Use the restore command on the server instead.`);
      return;
    }
    setChecking(true);
    try {
      const checked = await backupService.check(chosen);
      if (turn === latest.current) setResult(checked);
    } catch (err) {
      if (turn === latest.current) setError(errorMessage(err, "Could not check this file."));
    } finally {
      if (turn === latest.current) setChecking(false);
    }
  };

  return (
    <AdminCard title="Restore a backup" icon={History}>
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Replaces all data in the app with a backup. Admin accounts and their passwords stay as they are now.
        </p>

        <section className="space-y-2">
          <StepTitle n={1}>
            <Label htmlFor="backup-file" className="text-sm font-semibold">
              Choose a backup file
            </Label>
          </StepTitle>
          <Input
            id="backup-file"
            type="file"
            accept=".gz,application/gzip"
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          {checking && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Checking the file. Nothing is changed.
            </p>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertTitle>This file cannot be used</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </section>

        {file && result && (
          <>
            <section className="space-y-2">
              <StepTitle n={2}>Compare</StepTitle>
              <p className="text-sm">
                Made on <strong>{formatDateTime(result.createdAt, site?.timezone ?? "UTC")}</strong>. Anything added or
                changed since then will be gone.
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Records</TableHead>
                    <TableHead className="text-right">Now</TableHead>
                    <TableHead className="text-right">Backup</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.tables.map((t) => (
                    <TableRow key={t.name}>
                      <TableCell>{TABLE_LABELS[t.name] ?? t.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.now.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.backup.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>

            <section className="space-y-2">
              <StepTitle n={3}>Save how things are now</StepTitle>
              {wayBack ? (
                <p role="status" className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 break-words">Saved as {wayBack}. Restore that file to come back to this moment.</span>
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">This is your way back if the restore was a mistake.</p>
                  <DownloadBackupForm label="Download the current data" onDownloaded={setWayBack} />
                </>
              )}
            </section>

            <section className="space-y-2">
              <StepTitle n={4}>Restore</StepTitle>
              <Button variant="destructive" disabled={!wayBack} onClick={() => setConfirming(true)}>
                Restore this backup…
              </Button>
            </section>
            <RestoreDialog file={file} open={confirming} onClose={() => setConfirming(false)} />
          </>
        )}
      </div>
    </AdminCard>
  );
};

export default RestoreCard;

import React from "react";
import { DatabaseBackup, ShieldAlert } from "lucide-react";
import DownloadBackupForm from "@/components/backup/DownloadBackupForm";
import RestoreCard from "@/components/backup/RestoreCard";
import PageHeader from "@/components/common/PageHeader";
import AdminCard from "@/components/ui/AdminCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Admins only (see lib/access.ts and the server's /api/backup routes). */
const Backup: React.FC = () => (
  <div className="space-y-4 p-4 md:space-y-6 md:p-6">
    <PageHeader title="Backup" description="Save a copy of all data, or go back to an earlier one." />
    <Alert>
      <ShieldAlert className="h-4 w-4" />
      <AlertTitle>A backup file holds private data</AlertTitle>
      <AlertDescription>
        It contains visitors' names, contact details and visit history, check-in codes, and the scrambled passwords
        (hashes) of receptionists and hosts. Keep it somewhere safe, and never send it by email or chat.
      </AlertDescription>
    </Alert>
    <div className="grid grid-cols-1 items-start gap-4 md:gap-6 lg:grid-cols-2">
      <AdminCard title="Download a backup" icon={DatabaseBackup}>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Saves all sites, users, visitors, appointments and visits in one file. Admin passwords and open invite links
            are not included.
          </p>
          <DownloadBackupForm label="Download a backup" />
        </div>
      </AdminCard>
      <RestoreCard />
    </div>
  </div>
);

export default Backup;

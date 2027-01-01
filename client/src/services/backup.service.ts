// services/backup.service.ts
import { api, requestFile, saveBlob } from "@/lib/api";

/** The server's own limit; checked here first so nobody waits for an upload that will be refused. */
export const MAX_UPLOAD_MB = 50;

export interface BackupCheck {
  createdAt: string;
  tables: { name: string; now: number; backup: number }[];
}

export interface BackupStatus {
  running: boolean;
  phase: "loading" | "ready" | null;
  done: number;
  total: number;
  last: { id: string; ok: boolean; message: string; finishedAt: string } | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** In this device's local time. */
export const backupFileName = (at = new Date()) =>
  `visitor-management-pro-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}.jsonl.gz`;

export const backupService = {
  status: () => api.get<BackupStatus>("/backup/status"),
  /** Passwords travel in the body, never in an address. */
  download: async (password: string) => {
    const name = backupFileName();
    const { blob } = await requestFile("/backup/download", { method: "POST", body: { password } }, name);
    saveBlob(blob, name);
    return name;
  },
  check: (file: File) => api.post<BackupCheck>("/backup/check", file),
  /** Returns the restore's id once it has started; follow it with `status`. */
  restore: async (file: File, password: string) => {
    const { ticket } = await api.post<{ ticket: string }>("/backup/confirm", { password, confirm: "RESTORE" });
    return (await api.post<{ id: string }>("/backup/restore", file, { headers: { "X-Restore-Ticket": ticket } })).id;
  },
};

export default backupService;

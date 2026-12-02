// AppointmentTable.tsx
import React from "react";
import AdminTable, { Column } from "@/components/ui/AdminTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ban, Check, X } from "lucide-react";
import { formatDateInZone, formatDateTime } from "@/lib/datetime";
import { useSite } from "@/hooks/useSite";
import { APPOINTMENT_STATUS_LABELS, type Appointment, type AppointmentStatus } from "@/types/appointment.types";
import type { AppointmentSortColumn } from "@/services/appointments.service";

const STATUS_VARIANT: Record<AppointmentStatus, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "secondary",
  approved: "default",
  declined: "destructive",
  cancelled: "outline",
};

interface AppointmentTableProps {
  data: Appointment[];
  sortColumn: AppointmentSortColumn;
  sortDirection: "asc" | "desc";
  onSort: (column: AppointmentSortColumn) => void;
  onEdit: (data: Appointment) => void;
  /** Omit to hide the delete action (admins only). */
  onDelete?: (id: string) => void;
  /** Whether the signed-in user may approve, decline or cancel this row (admin, or its host). */
  canDecide?: (row: Appointment) => boolean;
  onApprove?: (row: Appointment) => void;
  onDecline?: (row: Appointment) => void;
  onCancelAppointment?: (row: Appointment) => void;
  /** Row id while a decision is being saved, to avoid double clicks. */
  busyId?: string | null;
  emptyMessage?: string;
}

const AppointmentTable: React.FC<AppointmentTableProps> = ({
  data,
  sortColumn,
  sortDirection,
  onSort,
  onEdit,
  onDelete,
  canDecide = () => false,
  onApprove,
  onDecline,
  onCancelAppointment,
  busyId,
  emptyMessage,
}) => {
  const { timezone } = useSite();
  const columns: Column[] = [
    {
      key: "visitor",
      header: "Name",
      sortable: true,
      render: (_: any, row: Appointment) =>
        row.visitorId?.fullname ||
        `${row.visitorId?.firstname} ${row.visitorId?.lastname}`,
    },
    {
      key: "visitorEmail",
      header: "Email",
      sortable: false,
      render: (_: any, row: Appointment) => row.visitorId?.email || "-",
    },
    {
      key: "host",
      header: "Host",
      sortable: true,
      render: (_: any, row: Appointment) => row.hostId?.name || "-",
    },
    {
      key: "visitorCompany",
      header: "Company",
      sortable: false,
      render: (_: any, row: Appointment) => row.visitorId?.company || "-",
    },
    {
      key: "purpose",
      header: "Purpose",
      sortable: true,
      render: (_: any, row: Appointment) => row.purpose,
    },
    {
      key: "scheduledAt",
      header: "Scheduled",
      sortable: true,
      render: (_: any, row: Appointment) => formatDateTime(row.scheduledAt, timezone),
    },
    {
      key: "createdAt",
      header: "Created",
      sortable: true,
      render: (_: any, row: Appointment) => formatDateInZone(row.createdAt, timezone),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (_: any, row: Appointment) => (
        <Badge variant={STATUS_VARIANT[row.status]} title={row.status === "declined" ? row.declineReason : undefined}>
          {APPOINTMENT_STATUS_LABELS[row.status] ?? row.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (_: any, row: Appointment) => {
        const decide = canDecide(row);
        const busy = busyId === row.id;
        const name = row.visitorId?.fullname || `${row.visitorId?.firstname ?? ""} ${row.visitorId?.lastname ?? ""}`.trim();
        return (
        <div className="flex space-x-1">
          {decide && row.status === "pending" && onApprove && (
            <Button
              variant="ghost"
              size="sm"
              className="text-green-600"
              title="Approve"
              aria-label={`Approve ${name}`}
              disabled={busy}
              onClick={() => onApprove(row)}
            >
              <Check className="h-4 w-4" />
            </Button>
          )}
          {decide && row.status === "pending" && onDecline && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              title="Decline"
              aria-label={`Decline ${name}`}
              disabled={busy}
              onClick={() => onDecline(row)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          {decide && row.status === "approved" && onCancelAppointment && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              title="Cancel appointment"
              aria-label={`Cancel ${name}`}
              disabled={busy}
              onClick={() => onCancelAppointment(row)}
            >
              <Ban className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-blue-400"
            title={row.status === "declined" || row.status === "cancelled" ? "View" : "Edit"}
            aria-label={`Edit ${name}`}
            onClick={() => onEdit(row)}
          >
            <FontAwesomeIcon icon={faEdit} className="h-4 w-4" />
          </Button>
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              title="Delete"
              aria-label={`Delete ${name}`}
              onClick={() => onDelete(row.id)}
            >
              <FontAwesomeIcon icon={faTrash} className="h-4 w-4" />
            </Button>
          )}
        </div>
        );
      },
    },
  ];

  return (
    <AdminTable
      columns={columns}
      data={data}
      sortColumn={sortColumn}
      sortDirection={sortDirection}
      onSort={(column) => onSort(column as AppointmentSortColumn)}
      emptyMessage={emptyMessage}
    />
  );
};

export default AppointmentTable;

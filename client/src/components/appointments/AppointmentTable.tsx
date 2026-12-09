// AppointmentTable.tsx
import React from "react";
import AdminTable, { Column } from "@/components/ui/AdminTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ban, Check, Pencil, Trash2, X } from "lucide-react";
import RowActionsMenu, { type RowAction } from "@/components/common/RowActionsMenu";
import { formatDateInZone, formatDateTime } from "@/lib/datetime";
import { useSite } from "@/hooks/useSite";
import { BREAKPOINTS, useMediaQuery } from "@/hooks/useMobile";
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
  // md–xl: the full action buttons do not fit beside the other columns.
  const compactActions = useMediaQuery(`(min-width: ${BREAKPOINTS.md}px) and (max-width: ${BREAKPOINTS.xl - 1}px)`);
  const nameOf = (row: Appointment) =>
    row.visitorId?.fullname || `${row.visitorId?.firstname ?? ""} ${row.visitorId?.lastname ?? ""}`.trim();

  /** Edit/View, Cancel and Delete: the "⋯" menu on phone cards and on tablet-width tables. */
  const moreActions = (row: Appointment): RowAction[] => {
    const closed = row.status === "declined" || row.status === "cancelled";
    const more: RowAction[] = [{ label: closed ? "View" : "Edit", icon: Pencil, onSelect: () => onEdit(row) }];
    if (canDecide(row) && row.status === "approved" && onCancelAppointment) {
      more.push({ label: "Cancel appointment", icon: Ban, onSelect: () => onCancelAppointment(row), disabled: busyId === row.id });
    }
    if (onDelete) more.push({ label: "Delete", icon: Trash2, onSelect: () => onDelete(row.id), destructive: true });
    return more;
  };

  /** Phone card: who/when/status up top, decisions as full buttons, the rest in "⋯". */
  const renderMobileCard = (row: Appointment) => {
    const decide = canDecide(row);
    const busy = busyId === row.id;
    const name = nameOf(row);
    const more = moreActions(row);
    const pendingDecision = decide && row.status === "pending";

    return (
      <article className="rounded-lg border bg-card p-3" aria-label={name}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="truncate font-medium">{name || "-"}</h4>
              <Badge variant={STATUS_VARIANT[row.status]}>{APPOINTMENT_STATUS_LABELS[row.status] ?? row.status}</Badge>
            </div>
            <p className="text-sm">{formatDateTime(row.scheduledAt, timezone)}</p>
            <p className="truncate text-sm text-muted-foreground">
              {[row.hostId?.name && `Host: ${row.hostId.name}`, row.visitorId?.company].filter(Boolean).join(" · ") || "-"}
            </p>
            {row.purpose && <p className="line-clamp-2 text-sm text-muted-foreground">{row.purpose}</p>}
            {row.status === "declined" && row.declineReason && (
              <p className="mt-1 text-xs text-muted-foreground">Reason: {row.declineReason}</p>
            )}
          </div>
          <RowActionsMenu label={`More actions for ${name}`} actions={more} />
        </div>
        {pendingDecision && (onApprove || onDecline) && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {onApprove && (
              <Button className="h-11" disabled={busy} onClick={() => onApprove(row)} aria-label={`Approve ${name}`}>
                <Check className="mr-1 h-4 w-4" /> Approve
              </Button>
            )}
            {onDecline && (
              <Button
                variant="outline"
                className="h-11 text-destructive"
                disabled={busy}
                onClick={() => onDecline(row)}
                aria-label={`Decline ${name}`}
              >
                <X className="mr-1 h-4 w-4" /> Decline
              </Button>
            )}
          </div>
        )}
      </article>
    );
  };

  const columns: Column[] = [
    {
      key: "visitor",
      header: "Name",
      sortable: true,
      // Email and host (from xl) and company (from 2xl) have their own columns; below that they sit under the name.
      render: (_: any, row: Appointment) => (
        <div className="min-w-0">
          <div className="font-medium">{nameOf(row)}</div>
          <div className="max-w-[11rem] truncate text-xs text-muted-foreground xl:hidden">
            {[row.visitorId?.company, row.visitorId?.email].filter(Boolean).join(" · ")}
          </div>
          {row.hostId?.name && <div className="text-xs text-muted-foreground xl:hidden">Host: {row.hostId.name}</div>}
          {row.visitorId?.company && (
            <div className="hidden text-xs text-muted-foreground xl:block 2xl:hidden">{row.visitorId.company}</div>
          )}
        </div>
      ),
    },
    {
      key: "visitorEmail",
      header: "Email",
      sortable: false,
      hideBelow: "xl",
      render: (_: any, row: Appointment) => (
        <div className="max-w-[12rem] truncate" title={row.visitorId?.email}>
          {row.visitorId?.email || "-"}
        </div>
      ),
    },
    {
      key: "host",
      header: "Host",
      sortable: true,
      hideBelow: "xl",
      render: (_: any, row: Appointment) => row.hostId?.name || "-",
    },
    {
      key: "visitorCompany",
      header: "Company",
      sortable: false,
      hideBelow: "2xl",
      render: (_: any, row: Appointment) => row.visitorId?.company || "-",
    },
    {
      key: "purpose",
      header: "Purpose",
      sortable: true,
      hideBelow: "xl",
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
      hideBelow: "2xl",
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
        // Tablet widths: keep Approve/Decline as icons, fold the rest into "⋯".
        if (compactActions) {
          return (
            <div className="flex items-center gap-1">
              {decide && row.status === "pending" && onApprove && (
                <Button variant="ghost" size="icon" className="text-green-600" title="Approve" aria-label={`Approve ${name}`} disabled={busy} onClick={() => onApprove(row)}>
                  <Check className="h-4 w-4" />
                </Button>
              )}
              {decide && row.status === "pending" && onDecline && (
                <Button variant="ghost" size="icon" className="text-destructive" title="Decline" aria-label={`Decline ${name}`} disabled={busy} onClick={() => onDecline(row)}>
                  <X className="h-4 w-4" />
                </Button>
              )}
              <RowActionsMenu label={`More actions for ${name}`} actions={moreActions(row)} />
            </div>
          );
        }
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
      renderMobileCard={renderMobileCard}
    />
  );
};

export default AppointmentTable;

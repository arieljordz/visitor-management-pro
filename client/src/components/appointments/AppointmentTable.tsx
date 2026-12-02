// AppointmentTable.tsx
import React from "react";
import AdminTable, { Column } from "@/components/ui/AdminTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
}

const AppointmentTable: React.FC<AppointmentTableProps> = ({
  data,
  sortColumn,
  sortDirection,
  onSort,
  onEdit,
  onDelete,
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
        <Badge variant={STATUS_VARIANT[row.status]}>{APPOINTMENT_STATUS_LABELS[row.status] ?? row.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (_: any, row: Appointment) => (
        <div className="flex space-x-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-blue-400"
            onClick={() => onEdit(row)}
          >
            <FontAwesomeIcon icon={faEdit} className="h-4 w-4" />
          </Button>
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => onDelete(row.id)}
            >
              <FontAwesomeIcon icon={faTrash} className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AdminTable
      columns={columns}
      data={data}
      sortColumn={sortColumn}
      sortDirection={sortDirection}
      onSort={(column) => onSort(column as AppointmentSortColumn)}
    />
  );
};

export default AppointmentTable;

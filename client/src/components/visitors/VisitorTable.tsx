// VisitorTable.tsx
import React from "react";
import AdminTable, { Column } from "@/components/ui/AdminTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2 } from "lucide-react";
import RowActionsMenu from "@/components/common/RowActionsMenu";
import { formatDateInZone } from "@/lib/datetime";
import { useSite } from "@/hooks/useSite";
import type { Visitor } from "@/types/visitor.types";

interface VisitorTableProps {
  data: Visitor[];
  sortColumn: keyof Visitor | "createdAt";
  sortDirection: "asc" | "desc";
  onSort: (column: keyof Visitor | "createdAt") => void;
  onEdit: (data: Partial<Visitor>) => void;
  onDelete: (id: string) => void;
}

const VisitorTable: React.FC<VisitorTableProps> = ({
  data,
  sortColumn,
  sortDirection,
  onSort,
  onEdit,
  onDelete,
}) => {
  const { timezone } = useSite();
  const nameOf = (row: Visitor) => row.fullname || `${row.firstname} ${row.lastname}`;

  const renderMobileCard = (row: Visitor) => {
    const name = nameOf(row);
    return (
      <article className="flex items-start gap-2 rounded-lg border bg-card p-3" aria-label={name}>
        <div className="min-w-0 flex-1">
          <h4 className="truncate font-medium">{name}</h4>
          {row.company && <p className="truncate text-sm">{row.company}</p>}
          <p className="truncate text-sm text-muted-foreground">{[row.email, row.phone].filter(Boolean).join(" · ") || "-"}</p>
          <p className="text-xs text-muted-foreground">Added {formatDateInZone(row.createdAt, timezone)}</p>
        </div>
        <RowActionsMenu
          label={`Actions for ${name}`}
          actions={[
            { label: "Edit", icon: Pencil, onSelect: () => onEdit(row) },
            { label: "Delete", icon: Trash2, onSelect: () => onDelete(row.id), destructive: true },
          ]}
        />
      </article>
    );
  };

  const columns: Column[] = [
    {
      key: "fullname",
      header: "Name",
      sortable: true,
      render: (_: any, row: Visitor) => (
        <div className="min-w-0">
          <div className="font-medium">{nameOf(row)}</div>
          {row.phone && <div className="text-xs text-muted-foreground xl:hidden">{row.phone}</div>}
        </div>
      ),
    },
    { key: "email", header: "Email", sortable: true, render: (_: unknown, row: Visitor) => row.email || "-" },
    { key: "phone", header: "Phone", sortable: true, hideBelow: "xl" },
    { key: "company", header: "Company", sortable: true },
    {
      key: "createdAt",
      header: "Created",
      sortable: true,
      hideBelow: "xl",
      render: (_: any, row: Visitor) => formatDateInZone(row.createdAt, timezone),
    },
    {
      key: "actions",
      header: "Actions",
      render: (_: any, row: Visitor) => (
        <div className="flex space-x-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-blue-400"
            aria-label={`Edit ${nameOf(row)}`}
            title="Edit"
            onClick={() => onEdit(row)}
          >
            <FontAwesomeIcon icon={faEdit} className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            aria-label={`Delete ${nameOf(row)}`}
            title="Delete"
            onClick={() => onDelete(row.id)}
          >
            <FontAwesomeIcon icon={faTrash} className="h-4 w-4" />
          </Button>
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
      onSort={onSort}
      renderMobileCard={renderMobileCard}
    />
  );
};

export default VisitorTable;

// UserTable.tsx
import React from "react";
import { Pencil, Power, PowerOff, Send } from "lucide-react";
import AdminTable, { Column } from "@/components/ui/AdminTable";
import RowActionsMenu, { type RowAction } from "@/components/common/RowActionsMenu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateInZone } from "@/lib/datetime";
import { useSite } from "@/hooks/useSite";
import { ROLE_LABELS, type User } from "@/types/user.types";
import type { UserSortColumn } from "@/services/users.service";

interface UserTableProps {
  data: User[];
  currentUserId?: string;
  sortColumn: UserSortColumn;
  sortDirection: "asc" | "desc";
  onSort: (column: UserSortColumn) => void;
  onEdit: (user: User) => void;
  onResendInvite: (user: User) => void;
  onToggleStatus: (user: User) => void;
}

const StatusBadge: React.FC<{ user: User }> = ({ user }) => {
  if (!user.isActive) return <Badge variant="destructive">Inactive</Badge>;
  if (user.invitePending) return <Badge variant="warning">Invited</Badge>;
  return <Badge variant="success">Active</Badge>;
};

const UserTable: React.FC<UserTableProps> = ({
  data,
  currentUserId,
  sortColumn,
  sortDirection,
  onSort,
  onEdit,
  onResendInvite,
  onToggleStatus,
}) => {
  const { timezone } = useSite();

  const renderMobileCard = (row: User) => {
    const actions: RowAction[] = [{ label: "Edit", icon: Pencil, onSelect: () => onEdit(row) }];
    if (row.invitePending && row.isActive) {
      actions.push({ label: "Resend invite", icon: Send, onSelect: () => onResendInvite(row) });
    }
    if (row.id !== currentUserId) {
      actions.push({
        label: row.isActive ? "Deactivate" : "Activate",
        icon: row.isActive ? PowerOff : Power,
        onSelect: () => onToggleStatus(row),
        destructive: row.isActive,
      });
    }
    return (
      <article className="flex items-start gap-2 rounded-lg border bg-background p-3" aria-label={row.name}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-sans font-medium">{row.name}</h3>
            <StatusBadge user={row} />
          </div>
          <p className="truncate text-sm text-muted-foreground">{row.email}</p>
          <p className="text-sm">{ROLE_LABELS[row.role]}</p>
          <p className="text-xs text-muted-foreground">
            Last sign-in: {row.lastLoginAt ? formatDateInZone(row.lastLoginAt, timezone) : "Never"}
          </p>
        </div>
        <RowActionsMenu label={`Actions for ${row.name}`} actions={actions} />
      </article>
    );
  };

  const columns: Column[] = [
    {
      key: "name",
      header: "Name",
      sortable: true,
      // Email has its own column from xl up; below that it sits under the name.
      render: (_: unknown, row: User) => (
        <div className="min-w-0">
          <div className="font-medium">{row.name}</div>
          <div className="max-w-[12rem] truncate text-xs text-muted-foreground xl:hidden">{row.email}</div>
        </div>
      ),
    },
    { key: "email", header: "Email", sortable: true, hideBelow: "xl" },
    { key: "role", header: "Role", sortable: true, render: (_: unknown, row: User) => ROLE_LABELS[row.role] },
    { key: "status", header: "Status", render: (_: unknown, row: User) => <StatusBadge user={row} /> },
    {
      key: "lastLoginAt",
      header: "Last sign-in",
      hideBelow: "xl",
      sortable: true,
      render: (_: unknown, row: User) => (row.lastLoginAt ? formatDateInZone(row.lastLoginAt, timezone) : "Never"),
    },
    {
      key: "createdAt",
      header: "Added",
      hideBelow: "xl",
      sortable: true,
      render: (_: unknown, row: User) => formatDateInZone(row.createdAt, timezone),
    },
    {
      key: "actions",
      header: "Actions",
      render: (_: unknown, row: User) => {
        const isSelf = row.id === currentUserId;
        return (
          <div className="flex space-x-1">
            <Button variant="ghost" size="sm" onClick={() => onEdit(row)} aria-label={`Edit ${row.name}`} title="Edit">
              <Pencil className="h-4 w-4" />
            </Button>
            {row.invitePending && row.isActive && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onResendInvite(row)}
                aria-label={`Resend invite to ${row.name}`}
                title="Resend invite"
              >
                <Send className="h-4 w-4" />
              </Button>
            )}
            {!isSelf && (
              <Button
                variant="ghost"
                size="sm"
                className={row.isActive ? "text-destructive" : "text-success"}
                onClick={() => onToggleStatus(row)}
                aria-label={`${row.isActive ? "Deactivate" : "Activate"} ${row.name}`}
                title={row.isActive ? "Deactivate" : "Activate"}
              >
                {row.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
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
      onSort={(column) => onSort(column as UserSortColumn)}
      emptyMessage="No users found"
      renderMobileCard={renderMobileCard}
    />
  );
};

export default UserTable;

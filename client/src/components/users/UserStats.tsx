import React from "react";
import { MailQuestion, UserCheck, UserX, Users } from "lucide-react";
import type { UserStatsOverview } from "@/types/user.types";

const UserStats: React.FC<{ stats?: UserStatsOverview }> = ({ stats }) => {
  const items = [
    { icon: Users, color: "text-primary", label: "Total users", value: stats?.totalUsers },
    { icon: UserCheck, color: "text-success", label: "Active", value: stats?.active },
    { icon: UserX, color: "text-destructive", label: "Inactive", value: stats?.inactive },
    { icon: MailQuestion, color: "text-warning", label: "Pending invites", value: stats?.pendingInvites },
  ];

  return (
    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map(({ icon: Icon, color, label, value }) => (
        <div key={label} className="rounded-lg border bg-card p-4">
          <div className="flex items-center">
            <Icon className={`mr-2 h-5 w-5 ${color}`} aria-hidden />
            <div>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-bold">{value ?? "–"}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default UserStats;

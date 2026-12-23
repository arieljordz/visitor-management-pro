import React from "react";
import { MailQuestion, UserCheck, UserX, Users } from "lucide-react";
import StatStrip from "@/components/common/StatStrip";
import type { UserStatsOverview } from "@/types/user.types";

const UserStats: React.FC<{ stats?: UserStatsOverview }> = ({ stats }) => (
  <StatStrip
    items={[
      { icon: Users, label: "Total users", value: stats?.totalUsers },
      { icon: UserCheck, tone: "success", label: "Active", value: stats?.active },
      { icon: UserX, tone: "destructive", label: "Inactive", value: stats?.inactive },
      { icon: MailQuestion, tone: "warning", label: "Pending invites", value: stats?.pendingInvites },
    ]}
  />
);

export default UserStats;

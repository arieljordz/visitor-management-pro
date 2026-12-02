import React from "react";
import PageHeader from "@/components/common/PageHeader";
import ProfileSettings from "@/components/settings/ProfileSettings";
import SecuritySettings from "@/components/settings/SecuritySettings";

// Site and notification settings arrive with later phases (see docs/ROADMAP.md).
const Settings: React.FC = () => (
  <div className="p-6">
    <PageHeader title="Settings" description="Manage your profile and password." />
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ProfileSettings />
      <SecuritySettings />
    </div>
  </div>
);

export default Settings;

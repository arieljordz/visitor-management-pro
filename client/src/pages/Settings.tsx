import React from "react";
import PageHeader from "@/components/common/PageHeader";
import ProfileSettings from "@/components/settings/ProfileSettings";
import SecuritySettings from "@/components/settings/SecuritySettings";
import SiteSettings from "@/components/settings/SiteSettings";
import { useAuth } from "@/contexts/AuthContext";

const Settings: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader
        title="Settings"
        description={isAdmin ? "Manage your profile, password and site." : "Manage your profile and password."}
      />
      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
        <ProfileSettings />
        <SecuritySettings />
        {isAdmin && <SiteSettings />}
      </div>
    </div>
  );
};

export default Settings;

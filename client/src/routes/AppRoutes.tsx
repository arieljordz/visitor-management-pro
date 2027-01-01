import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PublicRoute from "./PublicRoute";
import ProtectedRoute from "./ProtectedRoute";
import { PAGE_ROLES } from "@/lib/access";
import type { UserRole } from "@/types/user.types";

import Auth from "@/pages/Auth";
import ForgotPassword from "@/pages/auth/ForgotPassword";
import ResetPassword from "@/pages/auth/ResetPassword";
import AcceptInvite from "@/pages/auth/AcceptInvite";
import Dashboard from "@/pages/Dashboard";
import Users from "@/pages/Users";
import Visitors from "@/pages/Visitors";
import Appointments from "@/pages/Appointments";
import Settings from "@/pages/Settings";
import FrontDesk from "@/pages/FrontDesk";
import OnSite from "@/pages/OnSite";
import VisitBadge from "@/pages/VisitBadge";
import Reports from "@/pages/Reports";
import Backup from "@/pages/Backup";
import NotFound from "@/pages/NotFound";

const publicPage = (element: React.ReactNode) => <PublicRoute>{element}</PublicRoute>;
const page = (element: React.ReactNode, roles?: readonly UserRole[]) => (
  <ProtectedRoute roles={roles}>{element}</ProtectedRoute>
);

// ---------------- Routes ----------------
const AppRoutes: React.FC = () => (
  <Routes>
    {/* Public */}
    <Route path="/login" element={publicPage(<Auth />)} />
    <Route path="/forgot-password" element={publicPage(<ForgotPassword />)} />
    <Route path="/reset-password/:token" element={publicPage(<ResetPassword />)} />
    <Route path="/accept-invite/:token" element={publicPage(<AcceptInvite />)} />

    {/* Protected */}
    <Route path="/" element={page(<Navigate to="/dashboard" replace />)} />
    <Route path="/dashboard" element={page(<Dashboard />, PAGE_ROLES.dashboard)} />
    <Route path="/front-desk" element={page(<FrontDesk />, PAGE_ROLES.frontDesk)} />
    <Route path="/on-site" element={page(<OnSite />, PAGE_ROLES.onSite)} />
    {/* Print view: rendered without the app shell (see AppLayout). */}
    <Route path="/visits/:id/badge" element={page(<VisitBadge />, PAGE_ROLES.frontDesk)} />
    <Route path="/users" element={page(<Users />, PAGE_ROLES.users)} />
    <Route path="/visitors" element={page(<Visitors />, PAGE_ROLES.visitors)} />
    <Route path="/appointments" element={page(<Appointments />, PAGE_ROLES.appointments)} />
    <Route path="/reports" element={page(<Reports />, PAGE_ROLES.reports)} />
    <Route path="/backup" element={page(<Backup />, PAGE_ROLES.backup)} />
    <Route path="/settings" element={page(<Settings />, PAGE_ROLES.settings)} />

    {/* Catch-all */}
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default AppRoutes;

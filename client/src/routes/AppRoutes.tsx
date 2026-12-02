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
    <Route path="/users" element={page(<Users />, PAGE_ROLES.users)} />
    <Route path="/visitors" element={page(<Visitors />, PAGE_ROLES.visitors)} />
    <Route path="/appointments" element={page(<Appointments />, PAGE_ROLES.appointments)} />
    <Route path="/analytics" element={page(<Dashboard />, PAGE_ROLES.analytics)} />
    <Route path="/reports" element={page(<Dashboard />, PAGE_ROLES.reports)} />
    <Route path="/settings" element={page(<Settings />, PAGE_ROLES.settings)} />

    {/* Catch-all */}
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default AppRoutes;

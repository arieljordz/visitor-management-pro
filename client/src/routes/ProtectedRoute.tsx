import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import Spinner from "@/components/ui/LoadingSpinner";
import Forbidden from "@/pages/Forbidden";
import type { UserRole } from "@/types/user.types";

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Roles allowed on this page; omit for any signed-in user. */
  roles?: readonly UserRole[];
}

// Signed-out users go to /login (and come back afterwards); signed-in users
// without one of the roles see a 403 page.
const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, roles }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) return <Spinner fullscreen message="Loading..." />;

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles && !roles.includes(user.role)) return <Forbidden />;

  return <>{children}</>;
};

export default ProtectedRoute;

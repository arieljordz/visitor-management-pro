import { Navigate, useLocation, type Location } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import Spinner from "@/components/ui/LoadingSpinner";

// ---------------- Public Route Wrappers ----------------
// Signed-in users go back to the page they were sent away from, or the dashboard.
const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <Spinner fullscreen message="Loading..." />;

  if (isAuthenticated) {
    const from = (location.state as { from?: Location } | null)?.from;
    const target = from && from.pathname !== "/login" ? `${from.pathname}${from.search}` : "/dashboard";
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};

export default PublicRoute;

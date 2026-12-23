import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="text-center">
        <h1 className="mb-2 text-7xl font-bold text-primary text-glow">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">This page doesn't exist.</p>
        <a href="/" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 hover:text-primary-hover">
          Go to dashboard
        </a>
      </div>
    </div>
  );
};

export default NotFound;

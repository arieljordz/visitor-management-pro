import React from "react";
import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

const Forbidden: React.FC = () => (
  <div className="flex flex-col items-center justify-center gap-4 px-4 py-24 text-center">
    <ShieldAlert className="h-12 w-12 text-muted-foreground" aria-hidden />
    <h1 className="text-2xl font-semibold">You don't have access to this page</h1>
    <p className="max-w-md text-muted-foreground">
      Your role doesn't include this area. If you think that's wrong, ask an administrator.
    </p>
    <Button asChild>
      <Link to="/dashboard">Go to dashboard</Link>
    </Button>
  </div>
);

export default Forbidden;

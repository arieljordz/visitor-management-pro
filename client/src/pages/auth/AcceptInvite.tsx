// pages/auth/AcceptInvite.tsx
import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import AuthCard from "@/components/auth/AuthCard";
import NewPasswordForm from "@/components/auth/NewPasswordForm";
import { useAuth } from "@/contexts/AuthContext";
import authService from "@/services/auth.service";
import { errorMessage } from "@/lib/api";
import { ROLE_LABELS } from "@/types/user.types";

const AcceptInvite: React.FC = () => {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { acceptInvite } = useAuth();

  const invite = useQuery({
    queryKey: ["invite", token],
    queryFn: () => authService.getInvite(token),
    retry: false,
    staleTime: Infinity,
  });

  if (invite.isLoading) {
    return (
      <AuthCard title="Checking your invite">
        <div className="flex justify-center py-6">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      </AuthCard>
    );
  }

  if (invite.isError || !invite.data) {
    return (
      <AuthCard
        title="This invite link can't be used"
        footer={
          <Link to="/login" className="text-primary hover:underline">
            Go to sign in
          </Link>
        }
      >
        <div className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          <AlertTriangle className="h-10 w-10 text-warning" aria-hidden />
          <p>
            {errorMessage(invite.error, "The link is invalid or has expired.")} Ask your administrator to resend the
            invite.
          </p>
        </div>
      </AuthCard>
    );
  }

  const { name, email, role } = invite.data;

  const handleSubmit = async (password: string) => {
    try {
      await acceptInvite(token, password);
      toast.success(`Welcome, ${name}!`);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err, "Could not accept the invite."));
    }
  };

  return (
    <AuthCard
      title={`Welcome, ${name}`}
      description={
        <>
          You've been invited as <strong>{ROLE_LABELS[role] ?? role}</strong>. Choose a password for{" "}
          <strong>{email}</strong> to finish setting up your account.
        </>
      }
    >
      <NewPasswordForm submitLabel="Set password and sign in" onSubmit={handleSubmit} username={email} />
    </AuthCard>
  );
};

export default AcceptInvite;

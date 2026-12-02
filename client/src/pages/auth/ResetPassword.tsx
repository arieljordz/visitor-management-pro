// pages/auth/ResetPassword.tsx
import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import AuthCard from "@/components/auth/AuthCard";
import NewPasswordForm from "@/components/auth/NewPasswordForm";
import authService from "@/services/auth.service";
import { errorMessage } from "@/lib/api";

const ResetPassword: React.FC = () => {
  const { token = "" } = useParams();
  const navigate = useNavigate();

  const handleSubmit = async (password: string) => {
    try {
      await authService.resetPassword(token, password);
      toast.success("Password updated. Sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err, "Could not reset the password."));
    }
  };

  return (
    <AuthCard
      title="Choose a new password"
      description="Changing your password signs you out on every other device."
      footer={
        <>
          Link expired?{" "}
          <Link to="/forgot-password" className="text-primary hover:underline">
            Request a new one
          </Link>
        </>
      }
    >
      <NewPasswordForm submitLabel="Reset password" onSubmit={handleSubmit} />
    </AuthCard>
  );
};

export default ResetPassword;

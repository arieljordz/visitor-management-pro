// pages/Auth.tsx
import React from "react";
import LoginForm from "@/components/auth/LoginForm";
import AuthCard from "@/components/auth/AuthCard";

// There is no self-registration: accounts are created by an admin invite.
const Auth: React.FC = () => (
  <AuthCard
    title="Welcome back"
    description="Sign in to your visitor management account"
    footer="Need an account? Ask your administrator to send you an invite."
  >
    <LoginForm />
  </AuthCard>
);

export default Auth;

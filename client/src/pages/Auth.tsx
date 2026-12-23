// pages/Auth.tsx
import React from "react";
import LoginForm from "@/components/auth/LoginForm";
import AuthCard from "@/components/auth/AuthCard";

// There is no self-registration: accounts are created by an admin invite.
const Auth: React.FC = () => (
  <AuthCard title="Sign in" description="Use your work email.">
    <LoginForm />
  </AuthCard>
);

export default Auth;

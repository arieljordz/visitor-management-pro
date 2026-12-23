import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ResetPassword from "./ResetPassword";
import AcceptInvite from "./AcceptInvite";
import ForgotPassword from "./ForgotPassword";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ApiError } from "@/lib/api";

const mocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
  forgotPassword: vi.fn(),
  getInvite: vi.fn(),
  acceptInvite: vi.fn(),
}));

vi.mock("@/services/auth.service", () => {
  const svc = {
    resetPassword: mocks.resetPassword,
    forgotPassword: mocks.forgotPassword,
    getInvite: mocks.getInvite,
  };
  return { default: svc, authService: svc };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ acceptInvite: mocks.acceptInvite }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const renderAt = (path: string, routePath: string, element: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={<ThemeProvider>{element}</ThemeProvider>} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/dashboard" element={<p>dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("ResetPassword", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects a weak or mismatched password without calling the API", async () => {
    renderAt("/reset-password/tok123", "/reset-password/:token", <ResetPassword />);
    type(/^new password/i, "Abcdefg1");
    type(/confirm password/i, "Different1");
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(mocks.resetPassword).not.toHaveBeenCalled();
  });

  it("sends the token and password, then goes to sign in", async () => {
    mocks.resetPassword.mockResolvedValue(undefined);
    renderAt("/reset-password/tok123", "/reset-password/:token", <ResetPassword />);
    type(/^new password/i, "Abcdefg1");
    type(/confirm password/i, "Abcdefg1");
    fireEvent.click(screen.getByRole("button", { name: /reset password/i }));
    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledWith("tok123", "Abcdefg1"));
    expect(await screen.findByText("login page")).toBeInTheDocument();
  });
});

describe("ForgotPassword", () => {
  it("shows the same confirmation whatever the email", async () => {
    mocks.forgotPassword.mockResolvedValue(undefined);
    renderAt("/forgot-password", "/forgot-password", <ForgotPassword />);
    type(/email address/i, "someone@example.com");
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
  });
});

describe("AcceptInvite", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows who was invited and signs them in after setting a password", async () => {
    mocks.getInvite.mockResolvedValue({ name: "Hana Host", email: "hana@example.com", role: "host" });
    mocks.acceptInvite.mockResolvedValue(undefined);
    renderAt("/accept-invite/inv1", "/accept-invite/:token", <AcceptInvite />);

    expect(await screen.findByText(/welcome, hana host/i)).toBeInTheDocument();
    expect(screen.getByText("Host")).toBeInTheDocument();
    type(/^new password/i, "Abcdefg1");
    type(/confirm password/i, "Abcdefg1");
    fireEvent.click(screen.getByRole("button", { name: /set password and sign in/i }));

    await waitFor(() => expect(mocks.acceptInvite).toHaveBeenCalledWith("inv1", "Abcdefg1"));
    expect(await screen.findByText("dashboard page")).toBeInTheDocument();
  });

  it("explains when the link is invalid or expired", async () => {
    mocks.getInvite.mockRejectedValue(new ApiError("This invite link is invalid or has expired", 400));
    renderAt("/accept-invite/bad", "/accept-invite/:token", <AcceptInvite />);
    expect(await screen.findByText(/can't be used/i)).toBeInTheDocument();
    expect(screen.getByText(/invalid or has expired/i)).toBeInTheDocument();
  });
});

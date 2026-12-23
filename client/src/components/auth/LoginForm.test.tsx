import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginForm from "./LoginForm";
import { AuthProvider } from "@/contexts/AuthContext";
import { DEMO_ACCOUNTS, type DemoAccount } from "@/config";
import { ApiError } from "@/lib/api";

const mocks = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock("@/services/auth.service", () => {
  const svc = { initialize: () => Promise.resolve(null), login: mocks.login };
  return { default: svc, authService: svc };
});
// Its own accounts, so these tests still pass once the real list is emptied.
vi.mock("@/config", () => ({ DEMO_ACCOUNTS: [] as DemoAccount[] }));

const staff = { role: "Staff", email: "staff@demo.test", password: "Shared123" };
const admin = { role: "Admin", email: "admin@demo.test", password: "Shared456" };

const renderForm = async () => {
  render(
    <MemoryRouter>
      <AuthProvider>
        <LoginForm />
      </AuthProvider>
    </MemoryRouter>,
  );
  await act(async () => undefined); // the session check on load
};

describe("LoginForm test accounts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    DEMO_ACCOUNTS.splice(0, DEMO_ACCOUNTS.length, staff, admin);
  });

  it("starts closed", async () => {
    await renderForm();
    expect(screen.getByText(/just exploring/i).closest("details")).not.toHaveAttribute("open");
  });

  it("shows no panel when the list is empty", async () => {
    DEMO_ACCOUNTS.length = 0;
    await renderForm();
    expect(screen.queryByText(/just exploring/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("signs in through the form's own login, disables the buttons, and recovers from an error", async () => {
    let fail: (error: Error) => void = () => undefined;
    mocks.login.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    await renderForm();
    fireEvent.click(screen.getByText(/just exploring/i));
    const button = screen.getByLabelText("Sign in as Staff");
    fireEvent.click(button);

    await waitFor(() => expect(mocks.login).toHaveBeenCalledWith({ email: staff.email, password: staff.password }));
    expect(button).toBeDisabled();
    expect(screen.getByLabelText("Sign in as Admin")).toBeDisabled();

    await act(async () => fail(new ApiError("Invalid credentials", 401)));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");
    await waitFor(() => expect(button).toBeEnabled());

    // The form still takes a typed sign-in.
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "me@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Typed1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() =>
      expect(mocks.login).toHaveBeenLastCalledWith({ email: "me@example.com", password: "Typed1234" }),
    );
  });
});

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProtectedRoute from "./ProtectedRoute";
import { PAGE_ROLES, canAccess } from "@/lib/access";
import type { UserRole } from "@/types/user.types";

const auth = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth.current }));

const signedInAs = (role: UserRole) => {
  auth.current = { isLoading: false, isAuthenticated: true, user: { id: "u1", name: "Test", role } };
};

const LoginPage = () => {
  const from = (useLocation().state as { from?: { pathname: string } } | null)?.from;
  return (
    <>
      <p>login page</p>
      <p>returns to {from?.pathname ?? "nowhere"}</p>
    </>
  );
};

const renderUsersRoute = () =>
  render(
    <MemoryRouter initialEntries={["/users"]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/users"
          element={
            <ProtectedRoute roles={PAGE_ROLES.users}>
              <p>users page</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ProtectedRoute", () => {
  beforeEach(() => {
    auth.current = {};
  });

  it("sends signed-out visitors to /login", () => {
    auth.current = { isLoading: false, isAuthenticated: false, user: null };
    renderUsersRoute();
    expect(screen.getByText("login page")).toBeInTheDocument();
    expect(screen.getByText("returns to /users")).toBeInTheDocument();
  });

  it("forgets the page after a logout", () => {
    auth.current = { isLoading: false, isAuthenticated: false, loggedOut: true, user: null };
    renderUsersRoute();
    expect(screen.getByText("returns to nowhere")).toBeInTheDocument();
  });

  it("shows a 403 page to a receptionist on /users", () => {
    signedInAs("receptionist");
    renderUsersRoute();
    expect(screen.queryByText("users page")).not.toBeInTheDocument();
    expect(screen.getByText(/don't have access/i)).toBeInTheDocument();
  });

  it("lets an admin through", () => {
    signedInAs("admin");
    renderUsersRoute();
    expect(screen.getByText("users page")).toBeInTheDocument();
  });
});

describe("canAccess", () => {
  it("matches the role table", () => {
    expect(canAccess("host", "appointments")).toBe(true);
    expect(canAccess("host", "visitors")).toBe(false);
    expect(canAccess("receptionist", "visitors")).toBe(true);
    expect(canAccess("receptionist", "users")).toBe(false);
    expect(canAccess("admin", "users")).toBe(true);
    expect(canAccess(undefined, "dashboard")).toBe(false);
  });
});

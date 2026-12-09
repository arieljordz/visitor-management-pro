import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppLayout from "./AppLayout";
import { resetViewport, setViewportWidth } from "@/test/viewport";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: "u1", name: "Ada Admin", email: "ada@example.test", role: "admin" },
    logout: vi.fn(),
  }),
}));
vi.mock("@/contexts/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));

const renderApp = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <AppLayout>
        <Routes>
          <Route path="/dashboard" element={<p>dashboard page</p>} />
          <Route path="/visitors" element={<p>visitors page</p>} />
        </Routes>
      </AppLayout>
    </MemoryRouter>,
  );

const sidebar = () => document.getElementById("app-sidebar")!;

describe("AppLayout responsive shell", () => {
  afterEach(() => {
    resetViewport();
    localStorage.clear();
  });

  it("starts with the drawer closed on a phone and opens it from the menu button", () => {
    setViewportWidth(390);
    renderApp();
    expect(sidebar()).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(sidebar()).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes the phone drawer after navigating", () => {
    setViewportWidth(390);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("link", { name: "Visitors", hidden: true }));

    expect(screen.getByText("visitors page")).toBeInTheDocument();
    expect(sidebar()).toHaveAttribute("aria-hidden", "true");
    expect(document.body.style.overflow).toBe("");
  });

  it("closes the phone drawer when tapping the page you are already on", () => {
    setViewportWidth(390);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("link", { name: "Dashboard", hidden: true }));
    expect(sidebar()).toHaveAttribute("aria-hidden", "true");
  });

  it("closes the phone drawer on Escape", () => {
    setViewportWidth(390);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(sidebar()).toHaveAttribute("aria-hidden", "true");
  });

  it("shows an icon rail by default on a tablet", () => {
    setViewportWidth(800);
    renderApp();
    expect(sidebar()).toHaveClass("w-16");
    expect(screen.getByRole("link", { name: "Visitors" })).toHaveAttribute("title", "Visitors");
  });

  it("is expanded by default on a desktop and remembers a collapse", () => {
    setViewportWidth(1440);
    const { unmount } = renderApp();
    expect(sidebar()).toHaveClass("w-64");

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(sidebar()).toHaveClass("w-16");
    unmount();

    renderApp();
    expect(sidebar()).toHaveClass("w-16");
  });

  it("has no header search box", () => {
    setViewportWidth(1440);
    renderApp();
    expect(screen.queryByPlaceholderText("Search...")).not.toBeInTheDocument();
  });
});

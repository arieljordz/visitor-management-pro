import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppLayout from "./AppLayout";
import { listenForInstallPrompt } from "@/lib/installPrompt";
import { resetViewport, setViewportWidth } from "@/test/viewport";

const auth = vi.hoisted(() => ({ role: "admin" }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: "u1", name: "Ada Admin", email: "ada@example.test", role: auth.role },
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

const sidebar = () => document.getElementById("app-sidebar");

describe("AppLayout responsive shell", () => {
  afterEach(() => {
    resetViewport();
    localStorage.clear();
    auth.role = "admin";
  });

  it("shows bottom tabs instead of the sidebar on a phone, with the rest under More", async () => {
    setViewportWidth(390);
    renderApp();
    expect(sidebar()).toBeNull();
    expect(screen.queryByRole("button", { name: /sidebar/i })).not.toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Dashboard",
      "Front Desk",
      "On Site",
      "Appointments",
    ]);
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(within(nav).getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog", { name: "More" });
    expect(within(sheet).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Visitors",
      "Users",
      "Reports",
      "Backup",
      "Settings",
    ]);
  });

  it("closes the More sheet after navigating", async () => {
    setViewportWidth(390);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(await screen.findByRole("link", { name: "Visitors" }));

    expect(screen.getByText("visitors page")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("gives hosts all their pages as tabs, with no More", () => {
    auth.role = "host";
    setViewportWidth(390);
    renderApp();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Dashboard", "Appointments", "Settings"]);
    expect(within(nav).queryByRole("button")).not.toBeInTheDocument();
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
    expect(sidebar()).toHaveClass("w-60");

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(sidebar()).toHaveClass("w-16");
    unmount();

    renderApp();
    expect(sidebar()).toHaveClass("w-16");
  });

  it("shows an install button in the header once the browser offers installation", () => {
    listenForInstallPrompt();
    renderApp();
    expect(screen.queryByRole("button", { name: "Install app" })).not.toBeInTheDocument();

    const prompt = vi.fn().mockResolvedValue(undefined);
    act(() => void window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt })));
    fireEvent.click(screen.getByRole("button", { name: "Install app" }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Install app" })).not.toBeInTheDocument();
  });

  it("has no header search box", () => {
    setViewportWidth(1440);
    renderApp();
    expect(screen.queryByPlaceholderText("Search...")).not.toBeInTheDocument();
  });
});

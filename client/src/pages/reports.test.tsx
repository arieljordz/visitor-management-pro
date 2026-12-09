import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard";
import Reports from "./Reports";
import { addDays, localDateKey } from "@/lib/datetime";
import { resetViewport, setViewportWidth } from "@/test/viewport";
import type { DashboardSummary } from "@/types/dashboard.types";
import type { Visit, VisitStatus } from "@/types/visit.types";
import type { UserRole } from "@/types/user.types";

const visits = vi.hoisted(() => ({ list: vi.fn(), exportCsv: vi.fn() }));
const dashboard = vi.hoisted(() => ({ summary: vi.fn() }));
const auth = vi.hoisted(() => ({ role: "receptionist" as UserRole }));
const saveBlob = vi.hoisted(() => vi.fn());

vi.mock("@/services/visits.service", () => ({ default: visits, visitsService: visits }));
vi.mock("@/services/dashboard.service", () => ({ default: dashboard, dashboardService: dashboard }));
vi.mock("@/services/users.service", () => ({ default: { getHosts: vi.fn().mockResolvedValue({ items: [] }) } }));
vi.mock("@/hooks/useSite", () => ({ useSite: () => ({ timezone: "Asia/Manila" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1", role: auth.role, name: "Me" } }) }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<object>()), saveBlob }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const visit = (id: string, firstname: string, status: VisitStatus, overrides: Partial<Visit> = {}): Visit => ({
  id,
  visitorId: { id: `p-${id}`, firstname, lastname: "Doe", company: "Globex", siteId: "s1", createdAt: "", updatedAt: "" },
  hostId: { id: "h1", name: "Hannah Host", email: "hannah@example.com" },
  siteId: "s1",
  purpose: "Review",
  type: "pre_registered",
  status,
  expectedAt: "2026-12-03T01:00:00.000Z",
  checkInAt: status === "expected" ? null : "2026-12-03T01:05:00.000Z",
  checkOutAt: status === "checked_out" ? "2026-12-03T02:35:00.000Z" : null,
  autoCheckedOut: false,
  createdAt: "",
  updatedAt: "",
  ...overrides,
});

const renderPage = (page: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );

const lastListCall = () => visits.list.mock.calls[visits.list.mock.calls.length - 1][0];

beforeEach(() => {
  visits.list.mockReset();
  visits.exportCsv.mockReset();
  dashboard.summary.mockReset();
  saveBlob.mockReset();
  auth.role = "receptionist";
});

describe("Reports", () => {
  beforeEach(() => {
    visits.list.mockResolvedValue({
      items: [visit("a", "Ann", "checked_out", { autoCheckedOut: true }), visit("b", "Bob", "no_show")],
      meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
    });
  });

  it("shows the last seven site-local days by default", async () => {
    renderPage(<Reports />);
    const today = localDateKey(new Date(), "Asia/Manila");
    await screen.findByText("Ann Doe");
    expect(lastListCall()).toMatchObject({ from: addDays(today, -6), to: today, page: 1, limit: 10, sortColumn: "date", sortOrder: "desc" });
    expect(screen.getByLabelText("From")).toHaveValue(addDays(today, -6));

    const row = screen.getByText("Ann Doe").closest("tr")!;
    expect(within(row).getByText("Checked out")).toBeInTheDocument();
    expect(within(row).getByText("1h 30m")).toBeInTheDocument();
    expect(within(row).getByText("(auto)")).toBeInTheDocument();
    expect(screen.getByText("No-show")).toBeInTheDocument();
  });

  it("searches, sorts and goes back to page 1", async () => {
    renderPage(<Reports />);
    await screen.findByText("Ann Doe");

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "globex" } });
    await waitFor(() => expect(lastListCall()).toMatchObject({ q: "globex", page: 1 }), { timeout: 2000 });

    fireEvent.click(screen.getByRole("button", { name: /Visitor/ }));
    await waitFor(() => expect(lastListCall()).toMatchObject({ sortColumn: "visitor", sortOrder: "desc" }));
    fireEvent.click(screen.getByRole("button", { name: /Visitor/ }));
    await waitFor(() => expect(lastListCall()).toMatchObject({ sortColumn: "visitor", sortOrder: "asc" }));
  });

  it("refuses a start date after the end date", async () => {
    renderPage(<Reports />);
    await screen.findByText("Ann Doe");
    const calls = visits.list.mock.calls.length;
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2099-01-01" } });
    expect(await screen.findByText("The start date is after the end date.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
    expect(visits.list.mock.calls.length).toBe(calls);
  });

  it("exports the filtered visits as a file", async () => {
    const blob = new Blob(["csv"], { type: "text/csv" });
    visits.exportCsv.mockResolvedValue({ blob, filename: "visits-x.csv", headers: new Headers({ "X-Row-Count": "2" }) });
    renderPage(<Reports />);
    await screen.findByText("Ann Doe");

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "ann" } });
    fireEvent.click(screen.getByRole("button", { name: /Export CSV/ }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, "visits-x.csv"));
    const today = localDateKey(new Date(), "Asia/Manila");
    // What was typed, even before the list's debounce caught up.
    expect(visits.exportCsv).toHaveBeenCalledWith(expect.objectContaining({ q: "ann", to: today, sortColumn: "date" }));
  });
});

const summary = (overrides: Partial<DashboardSummary> = {}): DashboardSummary => ({
  scope: "site",
  timezone: "Asia/Manila",
  counts: { onSiteNow: 3, expectedToday: 4, checkedInToday: 7, noShowsThisWeek: 2, pendingApprovals: 5 },
  expectedToday: [visit("e1", "Eve", "expected")],
  recentCheckIns: [visit("c1", "Cal", "checked_in")],
  ...overrides,
});

describe("Dashboard", () => {
  it("shows the site's real numbers and lists to reception", async () => {
    dashboard.summary.mockResolvedValue(summary());
    renderPage(<Dashboard />);
    expect(await screen.findByTestId("stat-onSiteNow")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-expectedToday")).toHaveTextContent("4");
    expect(screen.getByTestId("stat-checkedInToday")).toHaveTextContent("7");
    expect(screen.getByTestId("stat-noShowsThisWeek")).toHaveTextContent("2");
    // Reception doesn't approve requests.
    expect(screen.queryByTestId("stat-pendingApprovals")).not.toBeInTheDocument();

    const expected = screen.getByRole("list", { name: "Expected today" });
    expect(within(expected).getByText("Eve Doe")).toBeInTheDocument();
    expect(within(expected).getByText(/for Hannah Host/)).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Recent check-ins" })).getByText("Cal Doe")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Front desk" })).toHaveAttribute("href", "/front-desk");
    expect(screen.getByText("On site now").closest("a")).toHaveAttribute("href", "/on-site");
  });

  it("gives a host their own view, without front-desk links", async () => {
    auth.role = "host";
    dashboard.summary.mockResolvedValue(summary({ scope: "host", recentCheckIns: [] }));
    renderPage(<Dashboard />);
    expect(await screen.findByText(/Your visitors on/)).toBeInTheDocument();
    expect(screen.getByTestId("stat-pendingApprovals")).toHaveTextContent("5");
    expect(screen.getByText("Pending approvals").closest("a")).toHaveAttribute("href", "/appointments");
    expect(screen.getByText("On site now").closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: "Front desk" })).not.toBeInTheDocument();
    expect(screen.getByText("No check-ins yet.")).toBeInTheDocument();
    // The host's own visitors: purpose instead of "for <host>".
    expect(screen.queryByText(/for Hannah Host/)).not.toBeInTheDocument();
  });

  it("offers a retry when the summary fails", async () => {
    dashboard.summary.mockRejectedValueOnce(new Error("down")).mockResolvedValue(summary());
    renderPage(<Dashboard />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("stat-onSiteNow")).toHaveTextContent("3");
  });
});

describe("Reports on a phone", () => {
  beforeEach(() => {
    setViewportWidth(390);
    visits.list.mockResolvedValue({
      items: [visit("a", "Ann", "checked_out")],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });
  afterEach(resetViewport);

  it("keeps search inline and moves the other filters into a sheet", async () => {
    renderPage(<Reports />);
    await screen.findByText("Ann Doe");
    expect(screen.getByLabelText("Search")).toBeInTheDocument();
    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = await screen.findByRole("dialog", { name: "Filters" });
    fireEvent.change(within(sheet).getByLabelText("From"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(lastListCall()).toMatchObject({ from: "2026-12-01" }));

    fireEvent.click(within(sheet).getByRole("button", { name: /show 1 visit/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Filters (1 active)" })).toBeInTheDocument();
  });
});

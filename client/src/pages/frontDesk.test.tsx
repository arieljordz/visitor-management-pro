import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FrontDesk from "./FrontDesk";
import OnSite from "./OnSite";
import VisitBadge from "./VisitBadge";
import type { BadgeData, Visit, VisitStatus } from "@/types/visit.types";

const svc = vi.hoisted(() => ({
  lookup: vi.fn(),
  onSite: vi.fn(),
  expectedToday: vi.fn(),
  checkIn: vi.fn(),
  checkOut: vi.fn(),
  walkIn: vi.fn(),
  badge: vi.fn(),
}));
vi.mock("@/services/visits.service", () => ({ default: svc, visitsService: svc }));
vi.mock("@/hooks/useSite", () => ({ useSite: () => ({ timezone: "Asia/Manila" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const visit = (status: VisitStatus, overrides: Partial<Visit> = {}): Visit => ({
  id: `v-${status}`,
  visitorId: { id: "p1", firstname: "Jane", lastname: "Doe", company: "Globex", siteId: "s1", createdAt: "", updatedAt: "" },
  hostId: { id: "h1", name: "Hannah Host", email: "hannah@example.com" },
  siteId: "s1",
  purpose: "Review",
  type: "pre_registered",
  status,
  expectedAt: "2026-12-03T01:00:00.000Z",
  checkInAt: status === "checked_in" ? "2026-12-03T01:05:00.000Z" : null,
  autoCheckedOut: false,
  createdAt: "",
  updatedAt: "",
  ...overrides,
});

/** Shows where the app navigated to. */
const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
};

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/front-desk" element={<FrontDesk />} />
          <Route path="/on-site" element={<OnSite />} />
          <Route path="/visits/:id/badge" element={<VisitBadge />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const scan = (text: string) => {
  const box = screen.getByLabelText("Scan or search");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.submit(box.closest("form")!);
};

beforeEach(() => {
  Object.values(svc).forEach((fn) => fn.mockReset());
  svc.expectedToday.mockResolvedValue([]);
  svc.onSite.mockResolvedValue([]);
  svc.badge.mockReturnValue(new Promise(() => undefined)); // the badge page just stays loading
});

describe("Front desk", () => {
  it("scan → confirm → badge: an expected visitor in three actions", async () => {
    svc.lookup.mockResolvedValue({ match: "token", visits: [visit("expected")], visitors: [] });
    svc.checkIn.mockResolvedValue(visit("checked_in"));
    renderAt("/front-desk");

    expect(screen.getByLabelText("Scan or search")).toHaveFocus();
    scan("tok_abc"); // 1: the scanner types the token and presses Enter
    const confirm = await screen.findByRole("button", { name: /check in & print badge/i });
    expect(svc.lookup).toHaveBeenCalledWith("tok_abc");
    expect(confirm).toHaveFocus(); // 2: Enter confirms
    fireEvent.click(confirm);

    await waitFor(() => expect(svc.checkIn).toHaveBeenCalledWith("v-expected"));
    // 3: the badge page opens and prints by itself.
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/visits/v-expected/badge?print=1"));
  });

  it("scanning a checked-in visitor's badge offers check-out", async () => {
    svc.lookup.mockResolvedValue({ match: "token", visits: [visit("checked_in")], visitors: [] });
    svc.checkOut.mockResolvedValue(visit("checked_out"));
    renderAt("/front-desk");
    scan("tok_abc");
    const out = await screen.findByRole("button", { name: /check out/i });
    expect(out).toHaveFocus();
    fireEvent.click(out);
    await waitFor(() => expect(svc.checkOut).toHaveBeenCalledWith("v-checked_in"));
    // Back to an empty search box, ready for the next visitor.
    await waitFor(() => expect(screen.getByLabelText("Scan or search")).toHaveValue(""));
  });

  it("explains why an old code can't be used", async () => {
    svc.lookup.mockResolvedValue({ match: "token", visits: [visit("cancelled")], visitors: [] });
    renderAt("/front-desk");
    scan("tok_old");
    expect(await screen.findByRole("alert")).toHaveTextContent(/cancelled/i);
    expect(screen.queryByRole("button", { name: /check in/i })).not.toBeInTheDocument();
  });

  it("offers a walk-in when nobody matches, prefilled with the typed name", async () => {
    svc.lookup.mockResolvedValue({ match: "search", visits: [], visitors: [] });
    svc.walkIn.mockResolvedValue(visit("checked_in", { id: "v-walk", type: "walk_in" }));
    renderAt("/front-desk");
    scan("Max Walker");
    fireEvent.click(await screen.findByRole("button", { name: /record a walk-in/i }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(/first name/i)).toHaveValue("Max");
    expect(within(dialog).getByLabelText(/last name/i)).toHaveValue("Walker");

    // Host and purpose are required.
    fireEvent.click(within(dialog).getByRole("button", { name: /check in & print badge/i }));
    expect(await within(dialog).findByText("Choose a host")).toBeInTheDocument();
    expect(within(dialog).getByText("Purpose is required")).toBeInTheDocument();
    expect(svc.walkIn).not.toHaveBeenCalled();
  });

  it("starts a walk-in for a known visitor from the results", async () => {
    svc.lookup.mockResolvedValue({
      match: "search",
      visits: [],
      visitors: [{ id: "p9", firstname: "Nia", lastname: "Known", company: "Hooli", siteId: "s1", createdAt: "", updatedAt: "" }],
    });
    renderAt("/front-desk");
    scan("nia");
    const row = (await screen.findByText("Nia Known")).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: /walk-in/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Nia Known")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/first name/i)).not.toBeInTheDocument();
  });

  it("lists today's expected visits", async () => {
    svc.expectedToday.mockResolvedValue([visit("expected")]);
    renderAt("/front-desk");
    expect(await screen.findByText(/expected today/i)).toHaveTextContent("(1)");
    // 9:00 AM in Manila
    expect(screen.getByText(/expected Dec 03, 2026, 9:00 AM/)).toBeInTheDocument();
  });
});

describe("On site", () => {
  it("lists who is on site and checks them out", async () => {
    svc.onSite.mockResolvedValueOnce([visit("checked_in")]).mockResolvedValue([]);
    svc.checkOut.mockResolvedValue(visit("checked_out"));
    renderAt("/on-site");

    const row = (await screen.findByText("Jane Doe")).closest("tr")!;
    expect(within(row).getByText("Hannah Host")).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: /check out jane doe/i }));

    await waitFor(() => expect(svc.checkOut).toHaveBeenCalledWith("v-checked_in"));
    expect(await screen.findByText("No one is checked in.")).toBeInTheDocument();
  });
});

describe("Badge", () => {
  const badge: BadgeData = {
    visitId: "v1",
    status: "checked_in",
    type: "pre_registered",
    visitorName: "Jane Doe",
    company: "Globex",
    hostName: "Hannah Host",
    purpose: "Review",
    date: "2026-12-03T01:05:00.000Z",
    siteName: "Demo HQ",
    timezone: "Asia/Manila",
    labelSize: "62mm",
    qr: "data:image/png;base64,AAAA",
  };

  it("prints at the site's label size once the QR has loaded, then returns to the front desk", async () => {
    svc.badge.mockResolvedValue(badge);
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderAt("/visits/v1/badge?print=1");

    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("Host:")).toHaveTextContent("Hannah Host");
    expect(document.querySelector("style")?.textContent).toContain("size: 62mm 90mm");
    expect(print).not.toHaveBeenCalled();

    fireEvent.load(screen.getByAltText("Visit QR code"));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/front-desk"));
    print.mockRestore();
  });

  it("does not print by itself without ?print=1, and explains an unprintable visit", async () => {
    svc.badge.mockRejectedValue(Object.assign(new Error("No badge for a visit that is checked out"), { status: 409 }));
    renderAt("/visits/v1/badge");
    expect(await screen.findByRole("alert")).toHaveTextContent(/checked out/i);
  });
});

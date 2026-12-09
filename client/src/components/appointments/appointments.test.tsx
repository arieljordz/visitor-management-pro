import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppointmentCreateModal from "./AppointmentCreateModal";
import AppointmentTable from "./AppointmentTable";
import DeclineAppointmentDialog from "./DeclineAppointmentDialog";
import type { Appointment, AppointmentStatus } from "@/types/appointment.types";
import type { UserRole } from "@/types/user.types";
import { resetViewport, setViewportWidth } from "@/test/viewport";

const auth = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth.current }));
vi.mock("@/hooks/useSite", () => ({ useSite: () => ({ timezone: "Asia/Manila" }) }));

const signedInAs = (role: UserRole) => {
  auth.current = { user: { id: "u1", name: "Hannah Host", email: "hannah@example.com", role, siteId: "s1" } };
};

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const appointment = (status: AppointmentStatus, overrides: Partial<Appointment> = {}): Appointment => ({
  id: `a-${status}`,
  visitorId: { id: "v1", firstname: "Jane", lastname: "Doe", email: "jane@example.com", siteId: "s1", createdAt: "", updatedAt: "" },
  hostId: { id: "u1", name: "Hannah Host", email: "hannah@example.com" },
  siteId: "s1",
  purpose: "Review",
  scheduledAt: "2026-12-10T01:30:00.000Z",
  status,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("AppointmentCreateModal", () => {
  beforeEach(() => signedInAs("host"));

  it("lets a host book with a new visitor, for themselves, in site time", async () => {
    const onSave = vi.fn();
    wrap(<AppointmentCreateModal isOpen editingAppointment={null} onCancel={vi.fn()} onSave={onSave} />);

    // No existing-visitor picker for hosts, and the host is fixed to them.
    expect(screen.queryByRole("tab", { name: /existing/i })).not.toBeInTheDocument();
    expect(screen.getByText(/approved right away/i)).toBeInTheDocument();

    fill(/first name/i, " Jane ");
    fill(/last name/i, "Doe");
    fill(/^email/i, "jane@example.com");
    fill(/purpose/i, "Quarterly review");
    fill(/date and time/i, "2026-12-10T09:30");
    fireEvent.click(screen.getByRole("button", { name: /book/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      visitor: { firstname: "Jane", lastname: "Doe", email: "jane@example.com" },
      hostId: "u1",
      purpose: "Quarterly review",
      // 9:30 AM in Manila (UTC+8)
      scheduledAt: "2026-12-10T01:30:00.000Z",
    });
  });

  it("shows what is missing and does not save", async () => {
    const onSave = vi.fn();
    wrap(<AppointmentCreateModal isOpen editingAppointment={null} onCancel={vi.fn()} onSave={onSave} />);
    fill(/^email/i, "not-an-email");
    fireEvent.click(screen.getByRole("button", { name: /book/i }));

    expect(await screen.findByText("First name is required")).toBeInTheDocument();
    expect(screen.getByText("Last name is required")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Purpose is required")).toBeInTheDocument();
    expect(screen.getByText("Pick a date and time")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("asks reception to pick a visitor and host, or switch to a new visitor", async () => {
    signedInAs("receptionist");
    wrap(<AppointmentCreateModal isOpen editingAppointment={null} onCancel={vi.fn()} onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /book/i }));
    expect(await screen.findByText("Choose a visitor")).toBeInTheDocument();
    expect(screen.getByText("Choose a host")).toBeInTheDocument();

    expect(screen.queryByLabelText(/first name/i)).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /new visitor/i }));
    expect(await screen.findByLabelText(/first name/i)).toBeInTheDocument();
  });

  it("has no status field, and a declined appointment is read-only", () => {
    wrap(<AppointmentCreateModal isOpen editingAppointment={appointment("declined")} onCancel={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByText(/declined and can no longer be changed/i)).toBeInTheDocument();
    expect(screen.queryByText(/^status$/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/purpose/i)).toBeDisabled();
    expect(screen.queryByRole("button", { name: /update/i })).not.toBeInTheDocument();
  });

  it("prefills an edit in site time", () => {
    wrap(<AppointmentCreateModal isOpen editingAppointment={appointment("pending")} onCancel={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByLabelText(/date and time/i)).toHaveValue("2026-12-10T09:30");
    expect(screen.getByLabelText(/purpose/i)).toHaveValue("Review");
  });
});

describe("AppointmentTable actions", () => {
  const renderTable = (rows: Appointment[], canDecide: boolean) => {
    const handlers = { onApprove: vi.fn(), onDecline: vi.fn(), onCancelAppointment: vi.fn() };
    wrap(
      <AppointmentTable
        data={rows}
        sortColumn="createdAt"
        sortDirection="desc"
        onSort={vi.fn()}
        onEdit={vi.fn()}
        canDecide={() => canDecide}
        {...handlers}
      />,
    );
    return handlers;
  };

  it("offers approve and decline on a pending row, cancel on an approved one", () => {
    const pending = appointment("pending");
    const handlers = renderTable([pending, appointment("approved", { id: "a2" })], true);
    const [pendingRow, approvedRow] = screen.getAllByRole("row").slice(1);

    fireEvent.click(within(pendingRow).getByRole("button", { name: /approve/i }));
    expect(handlers.onApprove).toHaveBeenCalledWith(pending);
    fireEvent.click(within(pendingRow).getByRole("button", { name: /decline/i }));
    expect(handlers.onDecline).toHaveBeenCalledWith(pending);
    expect(within(pendingRow).queryByRole("button", { name: /^cancel/i })).not.toBeInTheDocument();

    expect(within(approvedRow).queryByRole("button", { name: /approve/i })).not.toBeInTheDocument();
    fireEvent.click(within(approvedRow).getByRole("button", { name: /^cancel/i }));
    expect(handlers.onCancelAppointment).toHaveBeenCalledOnce();
  });

  it("hides decisions from someone who cannot make them", () => {
    renderTable([appointment("pending")], false);
    expect(screen.queryByRole("button", { name: /approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /decline/i })).not.toBeInTheDocument();
  });
});

describe("AppointmentTable on a phone", () => {
  afterEach(resetViewport);

  it("shows cards with Approve/Decline buttons and the rest in a menu", () => {
    setViewportWidth(390);
    const pending = appointment("pending");
    const onApprove = vi.fn();
    wrap(
      <AppointmentTable
        data={[pending]}
        sortColumn="createdAt"
        sortDirection="desc"
        onSort={vi.fn()}
        onEdit={vi.fn()}
        canDecide={() => true}
        onApprove={onApprove}
        onDecline={vi.fn()}
      />,
    );

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const card = screen.getByRole("article", { name: "Jane Doe" });
    expect(within(card).getByText("Pending")).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Approve Jane Doe" }));
    expect(onApprove).toHaveBeenCalledWith(pending);
    expect(within(card).getByRole("button", { name: "More actions for Jane Doe" })).toBeInTheDocument();
    // Column-header sorting is replaced by a sort control.
    expect(screen.getByRole("combobox", { name: "Sort by" })).toBeInTheDocument();
  });
});

describe("DeclineAppointmentDialog", () => {
  it("sends the trimmed reason, or none", async () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<DeclineAppointmentDialog isOpen onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: "  Out of office " } });
    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenLastCalledWith("Out of office"));

    rerender(<DeclineAppointmentDialog isOpen={false} onConfirm={onConfirm} onCancel={vi.fn()} />);
    rerender(<DeclineAppointmentDialog isOpen onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenLastCalledWith(undefined));
  });
});

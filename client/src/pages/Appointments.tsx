// Appointments.tsx
import React, { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { faUsers } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import AdminCard from "@/components/ui/AdminCard";
import AppointmentsTable from "@/components/appointments/AppointmentTable";
import AppointmentStats from "@/components/appointments/AppointmentStats";
import AppointmentCreateModal from "@/components/appointments/AppointmentCreateModal";
import { useAppointmentsData } from "@/hooks/useAppointmentsData";
import { Plus } from "lucide-react";
import Spinner from "@/components/ui/LoadingSpinner";
import PageHeader from "@/components/common/PageHeader";
import SearchBar from "@/components/common/SearchBar";
import PaginationControls from "@/components/common/PaginationControls";
import ActionConfirmModal from "@/components/ui/ActionConfirmModal";
import { useAuth } from "@/contexts/AuthContext";
import DeclineAppointmentDialog from "@/components/appointments/DeclineAppointmentDialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import appointmentsService from "@/services/appointments.service";
import { useSite } from "@/hooks/useSite";
import { formatDateTime } from "@/lib/datetime";
import type { Appointment } from "@/types/appointment.types";

type View = "all" | "requests";

const Appointments: React.FC = () => {
  const { user, hasRole } = useAuth();
  const { timezone } = useSite();
  const isAdmin = hasRole("admin");
  const isHost = hasRole("host");
  const canDelete = isAdmin;
  // Hosts decide on their own appointments; admins on any. Receptionists only book.
  const canSeeRequests = isAdmin || isHost;
  const canDecide = useCallback(
    (row: Appointment) => isAdmin || (isHost && !!user && row.hostId?.id === user.id),
    [isAdmin, isHost, user],
  );

  // ?view=requests (the link in the host's request email) shows pending appointments awaiting a decision.
  const [searchParams, setSearchParams] = useSearchParams();
  const view: View = canSeeRequests && searchParams.get("view") === "requests" ? "requests" : "all";
  const requestFilters = { status: "pending" as const, ...(isHost && user ? { hostId: user.id } : {}) };

  const { data: requestCount } = useQuery({
    queryKey: ["appointment-requests", requestFilters.hostId],
    queryFn: async () => (await appointmentsService.getAll({ ...requestFilters, limit: 1 })).meta.total,
    enabled: canSeeRequests,
  });

  const {
    // Data
    appointments,
    pagination,

    // Loading / error
    isLoading,
    isError,

    // Pagination / search / sort
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    searchTerm,
    setSearchTerm,
    sortColumn,
    sortOrder,
    handleSort,

    // Modal / editing
    isModalOpen,
    editingAppointment,
    openCreateModal,
    openEditModal,
    closeModal,

    // Delete
    requestDelete,
    isConfirmOpen,
    setIsConfirmOpen,
    confirmDelete,

    // CRUD
    handleSaveAppointment,

    // Decisions
    busyId,
    approve,
    declining,
    setDeclining,
    confirmDecline,
    cancelling,
    setCancelling,
    confirmCancel,
  } = useAppointmentsData(view === "requests" ? requestFilters : {});

  const changeView = (next: string) => {
    setCurrentPage(1);
    setSearchParams(next === "requests" ? { view: "requests" } : {}, { replace: true });
  };

  const summary = (a: Appointment | null) =>
    a
      ? `${a.visitorId?.fullname || `${a.visitorId?.firstname} ${a.visitorId?.lastname}`} on ${formatDateTime(a.scheduledAt, timezone)}`
      : undefined;

  if (isLoading) return <Spinner fullscreen message="Loading..." />;
  if (isError) return <p>Failed to load appointments.</p>;

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader
        title="Appointments Management"
        description="Manage and monitor detailed appointment information."
      />

      <AppointmentStats
        totalAppointments={pagination?.total ?? 0}
        activeAppointments={0}
        inactiveAppointments={0}
      />

      <AdminCard
        title="Appointments List"
        icon={faUsers}
        headerActions={
          (
            <Button
              onClick={() => openCreateModal()}
              className="bg-primary hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add Appointment
            </Button>
          )
        }
      >
        {canSeeRequests && (
          <Tabs value={view} onValueChange={changeView} className="mb-4">
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="requests" className="gap-2">
                Requests
                {!!requestCount && (
                  <Badge variant="secondary" className="h-5 px-1.5" aria-label={`${requestCount} awaiting a decision`}>
                    {requestCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {view === "requests" && (
          <p className="mb-3 text-sm text-muted-foreground">
            {isHost
              ? "Visits booked for you by someone else. Approve to send the visitor their QR code."
              : "Appointments waiting for their host's approval."}
          </p>
        )}

        <SearchBar
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search appointments..."
        />

        <AppointmentsTable
          data={appointments}
          sortColumn={sortColumn}
          sortDirection={sortOrder}
          onSort={handleSort}
          onEdit={openEditModal}
          onDelete={canDelete ? requestDelete : undefined}
          canDecide={canDecide}
          onApprove={approve}
          onDecline={setDeclining}
          onCancelAppointment={setCancelling}
          busyId={busyId}
          emptyMessage={view === "requests" ? "Nothing waiting for a decision." : undefined}
        />

        {/* ✅ Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <PaginationControls
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            totalRecords={pagination.total}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
          />
        )}
      </AdminCard>

      <AppointmentCreateModal
        isOpen={isModalOpen}
        editingAppointment={editingAppointment}
        onCancel={closeModal}
        onSave={handleSaveAppointment}
      />

      <DeclineAppointmentDialog
        isOpen={!!declining}
        summary={summary(declining)}
        onConfirm={confirmDecline}
        onCancel={() => setDeclining(null)}
      />

      <ActionConfirmModal
        isOpen={!!cancelling}
        type="custom"
        title="Cancel appointment"
        message={`Cancel the appointment for ${summary(cancelling) ?? "this visitor"}? Their QR code will stop working.`}
        confirmText="Cancel appointment"
        cancelText="Keep it"
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
      />

      <ActionConfirmModal
        isOpen={isConfirmOpen}
        type="delete"
        message="Are you sure you want to delete?"
        onConfirm={confirmDelete}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
};

export default Appointments;

// hooks/useAppointmentsData.ts
import { useState, useCallback } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import appointmentsService, {
  type AppointmentListParams,
  type AppointmentSortColumn,
} from "@/services/appointments.service";
import type { Appointment, AppointmentFormData } from "@/types/appointment.types";
import { errorMessage, type Paginated } from "@/lib/api";
import { useDebouncedValue } from "./useDebouncedValue";

const visitorName = (a: Appointment) =>
  a.visitorId?.fullname || `${a.visitorId?.firstname ?? ""} ${a.visitorId?.lastname ?? ""}`.trim() || "The visitor";

/** `filters` narrows the list, e.g. the Requests view: { status: "pending", hostId }. */
export const useAppointmentsData = (filters: Pick<AppointmentListParams, "status" | "hostId"> = {}) => {
  const queryClient = useQueryClient();

  // ------------------------------
  // Pagination / search / sorting
  // ------------------------------
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortColumn, setSortColumn] = useState<AppointmentSortColumn>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Debounced search term
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 500);

  const handleSort = useCallback(
    (column: AppointmentSortColumn) => {
      setSortOrder((prev) =>
        sortColumn === column ? (prev === "asc" ? "desc" : "asc") : "asc"
      );
      setSortColumn(column);
    },
    [sortColumn]
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  }, []);

  // ------------------------------
  // Fetch appointments
  // ------------------------------
  const { data, isLoading, isError } = useQuery<Paginated<Appointment>, Error>({
    queryKey: ["appointments", currentPage, itemsPerPage, debouncedSearchTerm, sortColumn, sortOrder, filters.status, filters.hostId],
    queryFn: () =>
      appointmentsService.getAll({
        ...filters,
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearchTerm,
        sortColumn,
        sortOrder,
      }),
    placeholderData: keepPreviousData,
  });

  const appointments = data?.items ?? [];
  const pagination = data?.meta;

  // ------------------------------
  // Modal / editing state
  // ------------------------------
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const openCreateModal = useCallback(() => {
    setEditingAppointment(null);
    setIsModalOpen(true);
  }, []);

  const openEditModal = useCallback((appointment: Appointment) => {
    setEditingAppointment(appointment);
    setIsModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingAppointment(null);
  }, []);

  // ------------------------------
  // CRUD handlers
  // ------------------------------
  const handleSaveAppointment = useCallback(
    async (formData: AppointmentFormData) => {
      try {
        if (editingAppointment) {
          await appointmentsService.updateAppointment(editingAppointment.id, formData);
          toast.success("Appointment updated successfully.");
        } else {
          const created = await appointmentsService.createAppointment(formData);
          toast.success(
            created.status === "approved"
              ? created.visitorId?.email
                ? "Appointment booked. The visitor will get an email with their QR code."
                : "Appointment booked. The visitor has no email, so there's no QR invitation."
              : `Appointment requested. ${created.hostId?.name ?? "The host"} has been asked to approve it.`,
          );
        }
        queryClient.invalidateQueries({ queryKey: ["appointments"] });
        queryClient.invalidateQueries({ queryKey: ["appointment-requests"] });
        closeModal();
      } catch (err: unknown) {
        toast.error(errorMessage(err, "Failed to save."));
      }
    },
    [editingAppointment, closeModal, queryClient]
  );

  // ------------------------------
  // Decisions: approve / decline / cancel
  // ------------------------------
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  const decide = useCallback(
    async (row: Appointment, action: () => Promise<Appointment>, success: string, fallback: string) => {
      setBusyId(row.id);
      try {
        await action();
        toast.success(success);
      } catch (err: unknown) {
        toast.error(errorMessage(err, fallback));
      } finally {
        setBusyId(null);
        // Refresh even on failure: a 409 usually means someone else changed it.
        queryClient.invalidateQueries({ queryKey: ["appointments"] });
        queryClient.invalidateQueries({ queryKey: ["appointment-requests"] });
      }
    },
    [queryClient],
  );

  const approve = useCallback(
    (row: Appointment) =>
      decide(
        row,
        () => appointmentsService.approve(row.id),
        row.visitorId?.email
          ? `Approved. ${visitorName(row)} will get an email with their QR code.`
          : `Approved. ${visitorName(row)} has no email, so there's no QR invitation.`,
        "Failed to approve.",
      ),
    [decide],
  );

  const confirmDecline = useCallback(
    async (reason?: string) => {
      if (!declining) return;
      await decide(declining, () => appointmentsService.decline(declining.id, reason), "Appointment declined.", "Failed to decline.");
      setDeclining(null);
    },
    [declining, decide],
  );

  const confirmCancel = useCallback(async () => {
    if (!cancelling) return;
    const row = cancelling;
    setCancelling(null);
    await decide(row, () => appointmentsService.cancel(row.id), "Appointment cancelled.", "Failed to cancel.");
  }, [cancelling, decide]);

  const requestDelete = useCallback((id: string) => {
    setConfirmDeleteId(id);
    setIsConfirmOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!confirmDeleteId) return;
    try {
      await appointmentsService.deleteAppointment(confirmDeleteId);
      toast.success("Appointment deleted successfully.");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["appointment-requests"] });
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Failed to delete appointment."));
    } finally {
      setConfirmDeleteId(null);
      setIsConfirmOpen(false);
    }
  }, [confirmDeleteId, queryClient]);

  // ------------------------------
  // Return values
  // ------------------------------
  return {
    // Data
    appointments,
    pagination,

    // Loading / error
    isLoading,
    isError,

    // Pagination / search / sort
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    searchTerm,
    setSearchTerm,
    handleSearchChange,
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
  };
};

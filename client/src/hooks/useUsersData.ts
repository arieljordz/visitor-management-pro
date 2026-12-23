// hooks/useUsersData.ts
import { useState, useCallback } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import usersService, { type InviteInput, type OpenWork, type UserSortColumn } from "@/services/users.service";
import type { User } from "@/types/user.types";
import { errorMessage, type Paginated } from "@/lib/api";
import { useDebouncedValue } from "./useDebouncedValue";

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** "2 upcoming visits and 1 pending request", or "" when nothing is open. */
export const describeOpenWork = ({ upcomingVisits, pendingRequests }: OpenWork) =>
  [
    upcomingVisits ? plural(upcomingVisits, "upcoming visit") : "",
    pendingRequests ? plural(pendingRequests, "pending request") : "",
  ]
    .filter(Boolean)
    .join(" and ");

export const useUsersData = () => {
  const queryClient = useQueryClient();
  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: ["users"] }), [queryClient]);

  // ------------------------------
  // Pagination / search / sorting
  // ------------------------------
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortColumn, setSortColumn] = useState<UserSortColumn>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 500);

  const handleSort = useCallback(
    (column: UserSortColumn) => {
      setSortOrder((prev) => (sortColumn === column ? (prev === "asc" ? "desc" : "asc") : "asc"));
      setSortColumn(column);
    },
    [sortColumn],
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  }, []);

  // ------------------------------
  // Queries
  // ------------------------------
  const { data, isLoading, isError } = useQuery<Paginated<User>, Error>({
    queryKey: ["users", "list", currentPage, itemsPerPage, debouncedSearchTerm, sortColumn, sortOrder],
    queryFn: () =>
      usersService.getAll({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearchTerm,
        sortColumn,
        sortOrder,
      }),
    placeholderData: keepPreviousData,
  });

  const statsQuery = useQuery({
    queryKey: ["users", "stats"],
    queryFn: () => usersService.stats().then((s) => s.overview),
  });

  // ------------------------------
  // Invite / edit modal
  // ------------------------------
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const openCreateModal = useCallback(() => {
    setEditingUser(null);
    setIsModalOpen(true);
  }, []);
  const openEditModal = useCallback((user: User) => {
    setEditingUser(user);
    setIsModalOpen(true);
  }, []);
  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingUser(null);
  }, []);

  /** Resolves on success; rejects so the form can stay open on failure. */
  const handleSaveUser = useCallback(
    async (values: InviteInput) => {
      try {
        if (editingUser) {
          await usersService.updateUser(editingUser.id, values);
          toast.success("User updated.");
        } else {
          await usersService.invite(values);
          toast.success(`Invite sent to ${values.email}.`);
        }
        invalidate();
        closeModal();
      } catch (err: unknown) {
        toast.error(errorMessage(err, editingUser ? "Could not update the user." : "Could not send the invite."));
        throw err;
      }
    },
    [editingUser, closeModal, invalidate],
  );

  // ------------------------------
  // Row actions
  // ------------------------------
  const resendInvite = useMutation({
    mutationFn: (user: User) => usersService.resendInvite(user.id),
    onSuccess: (_d, user) => toast.success(`Invite re-sent to ${user.email}.`),
    onError: (err) => toast.error(errorMessage(err, "Could not resend the invite.")),
  });

  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const setStatus = useMutation({
    mutationFn: (user: User) => usersService.setStatus(user.id, !user.isActive),
    onSuccess: ({ user, openWork }) => {
      toast.success(user.isActive ? `${user.name} can sign in again.` : `${user.name} was deactivated.`);
      const left = openWork ? describeOpenWork(openWork) : "";
      if (left) toast.warning(`${user.name} still has ${left}. Cancel or rebook them in Appointments.`, { duration: 12_000 });
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not change the user's status.")),
    onSettled: () => setStatusTarget(null),
  });

  const confirmStatusChange = useCallback(() => {
    if (statusTarget) setStatus.mutate(statusTarget);
  }, [statusTarget, setStatus]);

  return {
    users: data?.items ?? [],
    pagination: data?.meta,
    stats: statsQuery.data,
    isLoading,
    isError,

    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    searchTerm,
    handleSearchChange,
    sortColumn,
    sortOrder,
    handleSort,

    isModalOpen,
    editingUser,
    openCreateModal,
    openEditModal,
    closeModal,
    handleSaveUser,

    resendInvite: (user: User) => resendInvite.mutate(user),
    statusTarget,
    requestStatusChange: setStatusTarget,
    cancelStatusChange: () => setStatusTarget(null),
    confirmStatusChange,
    isChangingStatus: setStatus.isPending,
  };
};

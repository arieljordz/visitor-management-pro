// hooks/useUsersData.ts
import { useState, useCallback } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import usersService, { type UserInput, type UserSortColumn } from "@/services/users.service";
import type { User } from "@/types/user.types";
import { errorMessage, type Paginated } from "@/lib/api";
import { useDebouncedValue } from "./useDebouncedValue";

export const useUsersData = () => {
  const queryClient = useQueryClient();

  // ------------------------------
  // Pagination / search / sorting
  // ------------------------------
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortColumn, setSortColumn] = useState<keyof User | "createdAt">(
    "createdAt"
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Debounced search
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 500);

  const handleSort = useCallback(
    (column: keyof User | "createdAt") => {
      setSortOrder((prev) =>
        sortColumn === column ? (prev === "asc" ? "desc" : "asc") : "asc"
      );
      setSortColumn(column);
    },
    [sortColumn]
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearchTerm(value);
    setCurrentPage(1); // reset page when searching
  }, []);

  // ------------------------------
  // Fetch users
  // ------------------------------
  const { data, isLoading, isError } = useQuery<Paginated<User>, Error>({
    queryKey: ["users", currentPage, itemsPerPage, debouncedSearchTerm, sortColumn, sortOrder],
    queryFn: () =>
      usersService.getAll({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearchTerm,
        sortColumn: sortColumn as UserSortColumn,
        sortOrder,
      }),
    placeholderData: keepPreviousData,
  });

  const users = data?.items ?? [];
  const pagination = data?.meta;

  // ------------------------------
  // Modal / editing state
  // ------------------------------
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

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

  // ------------------------------
  // CRUD handlers
  // ------------------------------
  const handleSaveUser = useCallback(
    async (formData: Partial<User>) => {
      try {
        if (editingUser) {
          await usersService.updateUser(editingUser.id, formData);
          toast.success("User updated successfully.");
        } else {
          await usersService.createUser(formData as UserInput);
          toast.success("User created successfully.");
        }
        queryClient.invalidateQueries({ queryKey: ["users"] });
        closeModal();
      } catch (err: unknown) {
        toast.error(errorMessage(err, "Failed to save."));
      }
    },
    [editingUser, closeModal, queryClient]
  );

  const requestDelete = useCallback((id: string) => {
    setConfirmDeleteId(id);
    setIsConfirmOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!confirmDeleteId) return;
    try {
      await usersService.deleteUser(confirmDeleteId);
      toast.success("User deleted successfully.");
      queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Failed to delete user."));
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
    users,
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
    editingUser,
    openCreateModal,
    openEditModal,
    closeModal,

    // Delete
    requestDelete,
    isConfirmOpen,
    setIsConfirmOpen,
    confirmDelete,

    // CRUD
    handleSaveUser,
  };
};

// hooks/useVisitorsData.ts
import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import visitorsService from "@/services/visitors.service";
import type { Visitor, VisitorsResponse } from "@/types/visitor.types";
import { useDebouncedValue } from "./useDebouncedValue";

export const useVisitorsData = () => {
  const queryClient = useQueryClient();

  // ------------------------------
  // Pagination / search / sorting
  // ------------------------------
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortColumn, setSortColumn] = useState<keyof Visitor | "createdAt">(
    "createdAt"
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Debounced search term
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 500);

  const handleSort = useCallback(
    (column: keyof Visitor | "createdAt") => {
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
  // Fetch visitors
  // ------------------------------
  const { data, isLoading, isError } = useQuery<VisitorsResponse, Error>({
    queryKey: [
      "visitors",
      currentPage,
      itemsPerPage,
      debouncedSearchTerm,
      sortColumn,
      sortOrder,
    ],
    queryFn: async () => {
      const res = await visitorsService.getAll(
        currentPage,
        itemsPerPage,
        debouncedSearchTerm,
        sortColumn,
        sortOrder
      );
      return res;
    },
    placeholderData: () =>
      queryClient.getQueryData([
        "visitors",
        currentPage - 1,
        itemsPerPage,
        debouncedSearchTerm,
        sortColumn,
        sortOrder,
      ]) as VisitorsResponse,
  });

  const visitors = data?.data.visitors ?? [];
  const pagination = data?.data.pagination;

  // ------------------------------
  // Modal / editing state
  // ------------------------------
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState<Visitor | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const openCreateModal = useCallback(() => {
    setEditingVisitor(null);
    setIsModalOpen(true);
  }, []);

  const openEditModal = useCallback((visitor: Visitor) => {
    setEditingVisitor(visitor);
    setIsModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingVisitor(null);
  }, []);

  // ------------------------------
  // CRUD handlers
  // ------------------------------
  const handleSaveVisitor = useCallback(
    async (formData: Partial<Visitor>) => {
      try {
        if (editingVisitor) {
          await visitorsService.updateVisitor(editingVisitor.id, formData);
          toast.success("Visitor updated successfully.");
        } else {
          await visitorsService.createVisitor(formData);
          toast.success("Visitor created successfully.");
        }
        queryClient.invalidateQueries({ queryKey: ["visitors"] });
        closeModal();
      } catch (err: unknown) {
        if (err instanceof Error) toast.error(err.message);
        console.error("❌ Error saving visitor:", err);
      }
    },
    [editingVisitor, closeModal, queryClient]
  );

  const requestDelete = useCallback((id: string) => {
    setConfirmDeleteId(id);
    setIsConfirmOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!confirmDeleteId) return;
    try {
      await visitorsService.deleteVisitor(confirmDeleteId);
      toast.success("Visitor deleted successfully.");
      queryClient.invalidateQueries({ queryKey: ["visitors"] });
    } catch (err: unknown) {
      console.error("❌ Error deleting visitor:", err);
      toast.error("Failed to delete visitor.");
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
    visitors,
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
    editingVisitor,
    openCreateModal,
    openEditModal,
    closeModal,

    // Delete
    requestDelete,
    isConfirmOpen,
    setIsConfirmOpen,
    confirmDelete,

    // CRUD
    handleSaveVisitor,
  };
};

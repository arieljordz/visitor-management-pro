// Visitors.tsx
import React from "react";
import { Button } from "@/components/ui/button";
import AdminCard from "@/components/ui/AdminCard";
import VisitorsTable from "@/components/visitors/VisitorTable";
import VisitorCreateModal from "@/components/visitors/VisitorCreateModal";
import { useVisitorsData } from "@/hooks/useVisitorsData";
import { Contact, Plus } from "lucide-react";
import Spinner from "@/components/ui/LoadingSpinner";
import PageHeader from "@/components/common/PageHeader";
import SearchBar from "@/components/common/SearchBar";
import PaginationControls from "@/components/common/PaginationControls";
import ActionConfirmModal from "@/components/ui/ActionConfirmModal";

const Visitors: React.FC = () => {
  const {
    // Data
    visitors,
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
  } = useVisitorsData();

  if (isLoading) return <Spinner fullscreen message="Loading..." />;
  if (isError) return <p className="p-4 text-destructive md:p-6">Failed to load visitors.</p>;

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader
        title="Visitors"
        description="Everyone who has visited or been booked, with their contact details."
      />

      <AdminCard
        title={pagination ? `Visitor list (${pagination.total})` : "Visitor list"}
        icon={Contact}
        headerActions={
          <Button
            onClick={() => openCreateModal()}
          >
            <Plus className="h-4 w-4" />
            Add visitor
          </Button>
        }
      >
        <SearchBar
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          placeholder="Search visitors..."
        />

        <VisitorsTable
          data={visitors}
          sortColumn={sortColumn}
          sortDirection={sortOrder}
          onSort={handleSort}
          onEdit={openEditModal}
          onDelete={requestDelete}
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

      <VisitorCreateModal
        isOpen={isModalOpen}
        editingVisitor={editingVisitor}
        onCancel={closeModal}
        onSave={handleSaveVisitor}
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

export default Visitors;

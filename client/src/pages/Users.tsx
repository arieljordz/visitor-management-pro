// Users.tsx
import React from "react";
import { faUsers } from "@fortawesome/free-solid-svg-icons";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import AdminCard from "@/components/ui/AdminCard";
import UsersTable from "@/components/users/UserTable";
import UserStats from "@/components/users/UserStats";
import UserCreateModal from "@/components/users/UserCreateModal";
import { useUsersData } from "@/hooks/useUsersData";
import { useAuth } from "@/contexts/AuthContext";
import Spinner from "@/components/ui/LoadingSpinner";
import PageHeader from "@/components/common/PageHeader";
import SearchBar from "@/components/common/SearchBar";
import PaginationControls from "@/components/common/PaginationControls";
import ActionConfirmModal from "@/components/ui/ActionConfirmModal";

const Users: React.FC = () => {
  const { user: me } = useAuth();
  const {
    users,
    pagination,
    stats,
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
    resendInvite,
    statusTarget,
    requestStatusChange,
    cancelStatusChange,
    confirmStatusChange,
  } = useUsersData();

  if (isLoading) return <Spinner fullscreen message="Loading..." />;
  if (isError) return <p className="p-4 md:p-6">Failed to load users.</p>;

  const deactivating = statusTarget?.isActive ?? false;

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader title="Users" description="Invite staff, set their roles and control who can sign in." />

      <UserStats stats={stats} />

      <AdminCard
        title="Users List"
        icon={faUsers}
        headerActions={
          <Button onClick={openCreateModal} className="bg-primary hover:bg-primary-hover">
            <UserPlus className="h-4 w-4 mr-1" />
            Invite user
          </Button>
        }
      >
        <SearchBar searchTerm={searchTerm} setSearchTerm={handleSearchChange} placeholder="Search users..." />

        <UsersTable
          data={users}
          currentUserId={me?.id}
          sortColumn={sortColumn}
          sortDirection={sortOrder}
          onSort={handleSort}
          onEdit={openEditModal}
          onResendInvite={resendInvite}
          onToggleStatus={requestStatusChange}
        />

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

      <UserCreateModal
        isOpen={isModalOpen}
        editingUser={editingUser}
        currentUserId={me?.id}
        onCancel={closeModal}
        onSave={handleSaveUser}
      />

      <ActionConfirmModal
        isOpen={!!statusTarget}
        type="custom"
        title={deactivating ? "Deactivate user" : "Activate user"}
        confirmText={deactivating ? "Deactivate" : "Activate"}
        message={
          deactivating
            ? `${statusTarget?.name} will be signed out and won't be able to sign in until reactivated.`
            : `${statusTarget?.name} will be able to sign in again.`
        }
        onConfirm={confirmStatusChange}
        onCancel={cancelStatusChange}
      />
    </div>
  );
};

export default Users;

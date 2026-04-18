"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { userService } from "@/features/users/api/user.service";
import type { User } from "@/features/users/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProvisionUserDialog } from "@/features/users/components/ProvisionUserDialog";
import { EditUserDialog } from "@/features/users/components/EditUserDialog";
import { UserTable } from "@/features/users/components/UserTable";
import { Search, Plus } from "lucide-react";

export default function AdminUsersPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isProvisionOpen, setIsProvisionOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (user.role !== "ADMIN") {
      router.push("/");
      return;
    }
    fetchUsers();
  }, [user, router]);

  const fetchUsers = async () => {
    try {
      const data = await userService.getUsers();
      setUsers(data);
    } catch (error) {
      console.error("Failed to fetch users:", error);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const searchLower = search.toLowerCase();
    const matchesSearch =
      u.firstName.toLowerCase().includes(searchLower) ||
      u.lastName.toLowerCase().includes(searchLower) ||
      u.email.toLowerCase().includes(searchLower) ||
      u.employeeId.toLowerCase().includes(searchLower);

    const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
    const matchesStatus = statusFilter === "ALL" || u.accountStatus === statusFilter;

    return matchesSearch && matchesRole && matchesStatus;
  });

  const handleUserProvisioned = () => {
    fetchUsers();
  };

  const handleEditClick = (u: User) => {
    setEditingUser(u);
    setIsEditOpen(true);
  };

  if (!user || user.role !== "ADMIN") {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            User Management
          </h1>
          <p className="text-[var(--text-secondary)] mt-1">
            Manage employee access and provisioning
          </p>
        </div>
        <Button
          onClick={() => setIsProvisionOpen(true)}
          className="bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white"
        >
          <Plus className="h-4 w-4 mr-2" />
          Provision Employee
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
        <div className="relative max-w-md w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
          <Input
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-[var(--bg-surface)]"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-10 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus-visible:outline-none focus:ring-2 focus:ring-[var(--color-brand-accent)]"
        >
          <option value="ALL">All Roles</option>
          <option value="ADMIN">Administrator</option>
          <option value="INVESTIGATOR">Investigator</option>
          <option value="MLE">ML Engineer</option>
          <option value="OPS">Operations</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus-visible:outline-none focus:ring-2 focus:ring-[var(--color-brand-accent)]"
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      <UserTable 
        users={filteredUsers} 
        loading={loading} 
        onEditClick={handleEditClick} 
      />

      <ProvisionUserDialog
        open={isProvisionOpen}
        onOpenChange={setIsProvisionOpen}
        onSuccess={handleUserProvisioned}
      />

      <EditUserDialog
        user={editingUser}
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        onSuccess={handleUserProvisioned}
      />
    </div>
  );
}
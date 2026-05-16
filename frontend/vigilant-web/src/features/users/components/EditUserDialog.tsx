"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { userService } from "@/features/users/api/user.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editUserSchema, type EditUserFormData, roleOptions, tenantOptions } from "@/config/schemas";
import { X, AlertCircle, BarChart3, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import type { User, UserRole, AccountStatus, TenantScope } from "@/features/users/types";

interface EditUserDialogProps {
  user: User | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function EditUserDialog({ user, open, onOpenChange, onSuccess }: EditUserDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EditUserFormData>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      role: "INVESTIGATOR",
      accountStatus: "ACTIVE",
      tenant_scope: "global",
      avatarUrl: "",
    },
  });

  const selectedRole = watch("role");

  // Dynamically enforce global scope for ADMIN/OPS
  useEffect(() => {
    if (selectedRole === "ADMIN" || selectedRole === "OPS") {
      setValue("tenant_scope", "global");
    }
  }, [selectedRole, setValue]);

  useEffect(() => {
    if (user && open) {
      reset({
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        accountStatus: user.accountStatus,
        tenant_scope: user.tenant_scope,
        avatarUrl: user.avatarUrl || "",
      });
      setError(null);
    }
  }, [user, open, reset]);

  const onSubmit = async (data: EditUserFormData) => {
    if (!user) return;
    setIsLoading(true);
    setError(null);
    try {
      await userService.updateUser(user.id, data);
      toast.success("User permissions updated");
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setIsLoading(false);
    }
  };

  if (!open || !user) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => onOpenChange(false)}
      />
      <div className="relative z-10 w-full max-w-2xl mx-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)]">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  User Permissions & Performance
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">ID: {user.employeeId}</p>
              </div>
            </div>
            <button
              onClick={() => onOpenChange(false)}
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            {/* Left: Performance Stats (Read-Only) */}
            <div className="lg:col-span-2 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--text-tertiary)] mb-4">
                Productivity Analytics
              </h3>
              
              <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg-main)]/50 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <span>Alerts Resolved</span>
                  </div>
                  <span className="font-bold text-[var(--text-primary)]">
                    {user.productivity?.alertsResolved ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <Clock className="h-4 w-4 text-cyan-500" />
                    <span>Avg Resolution</span>
                  </div>
                  <span className="font-bold text-[var(--text-primary)]">
                    {user.productivity ? `${(user.productivity.avgResolutionTimeMs / 60000).toFixed(1)}m` : "0.0m"}
                  </span>
                </div>
                <div className="pt-4 mt-4 border-t border-[var(--border)] flex items-center justify-between">
                  <div className="text-xs text-[var(--text-tertiary)]">Reliability Score</div>
                  <div className="text-xs font-bold text-emerald-500">98.4%</div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[var(--color-brand-accent)]/20 bg-[var(--color-brand-accent)]/5">
                <p className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-brand-accent)] mb-1">Security Audit</p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Last login from {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : "Never"}
                </p>
              </div>
            </div>

            {/* Right: Edit Form */}
            <form onSubmit={handleSubmit(onSubmit)} className="lg:col-span-3 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-firstName" className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                    First Name
                  </Label>
                  <Input id="edit-firstName" {...register("firstName")} className="bg-[var(--bg-main)] h-9" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-lastName" className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                    Last Name
                  </Label>
                  <Input id="edit-lastName" {...register("lastName")} className="bg-[var(--bg-main)] h-9" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-role" className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Access Role
                </Label>
                <select
                  id="edit-role"
                  {...register("role")}
                  className="flex h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-1 text-sm text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-brand-accent)]"
                >
                  {roleOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-tenant" className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Tenant Scope
                </Label>
                <select
                  id="edit-tenant"
                  disabled={selectedRole === "ADMIN" || selectedRole === "OPS"}
                  {...register("tenant_scope")}
                  className="flex h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-1 text-sm text-[var(--text-primary)] disabled:opacity-50"
                >
                  {tenantOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                {(selectedRole === "ADMIN" || selectedRole === "OPS") && (
                  <p className="text-[10px] text-[var(--text-tertiary)] italic">System roles are hardcoded to Global Scope.</p>
                )}
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="edit-accountStatus" className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Account Status
                </Label>
                <select
                  id="edit-accountStatus"
                  {...register("accountStatus")}
                  className="flex h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-1 text-sm text-[var(--text-primary)]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>

              <div className="flex gap-3 pt-6 border-t border-[var(--border)]">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="flex-1 h-10">
                  Cancel
                </Button>
                <Button type="submit" disabled={isLoading} className="flex-1 h-10 bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white font-bold">
                  {isLoading ? "Syncing..." : "Apply Permissions"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

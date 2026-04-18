"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { userService } from "@/features/users/api/user.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editUserSchema, type EditUserFormData, roleOptions } from "@/config/schemas";
import { X, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@/features/users/types";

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
    formState: { errors },
  } = useForm<EditUserFormData>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      role: "INVESTIGATOR",
      accountStatus: "ACTIVE",
      avatarUrl: "",
    },
  });

  useEffect(() => {
    if (user && open) {
      reset({
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        accountStatus: user.accountStatus as any, // assuming AccountStatus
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
      toast.success("User updated successfully");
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
      <div className="relative z-10 w-full max-w-md mx-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Edit User: {user.employeeId}
            </h2>
            <button
              onClick={() => onOpenChange(false)}
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="flex items-center gap-3 rounded-lg border border-[var(--color-status-error)]/20 bg-[var(--color-status-error)]/10 p-4 text-sm text-[var(--color-status-error)]">
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="edit-firstName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                First Name
              </Label>
              <Input
                id="edit-firstName"
                {...register("firstName")}
                className="bg-[var(--bg-main)]"
              />
              {errors.firstName && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.firstName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-lastName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Last Name
              </Label>
              <Input
                id="edit-lastName"
                {...register("lastName")}
                className="bg-[var(--bg-main)]"
              />
              {errors.lastName && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.lastName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-role" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Role
              </Label>
              <select
                id="edit-role"
                {...register("role")}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.role && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.role.message}
                </p>
              )}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="edit-accountStatus" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Account Status
              </Label>
              <select
                id="edit-accountStatus"
                {...register("accountStatus")}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
              {errors.accountStatus && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.accountStatus.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-avatarUrl" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Avatar URL (Optional)
              </Label>
              <Input
                id="edit-avatarUrl"
                placeholder="https://example.com/avatar.png"
                {...register("avatarUrl")}
                className="bg-[var(--bg-main)]"
              />
              {errors.avatarUrl && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.avatarUrl.message}
                </p>
              )}
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white"
              >
                {isLoading ? "Updating..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

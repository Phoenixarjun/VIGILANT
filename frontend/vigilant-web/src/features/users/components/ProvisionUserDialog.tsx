"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { userService } from "@/features/users/api/user.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { provisionUserSchema, type ProvisionUserFormData, roleOptions } from "@/config/schemas";
import { X, AlertCircle } from "lucide-react";
import { toast } from "sonner";

interface ProvisionUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ProvisionUserDialog({ open, onOpenChange, onSuccess }: ProvisionUserDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProvisionUserFormData>({
    resolver: zodResolver(provisionUserSchema),
  });

  const onSubmit = async (data: ProvisionUserFormData) => {
    setIsLoading(true);
    setError(null);
    try {
      await userService.provisionUser({
        firstName: data.firstName,
        lastName: data.lastName,
        emailPrefix: data.emailPrefix,
        role: data.role,
        tenant_scope: data.tenant_scope,
      });
      reset();
      onSuccess();
      onOpenChange(false);
      toast.success("User provisioned.", {
        description: "Temporary password is Welcome@123. The user must force-change it on login.",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to provision user");
    } finally {
      setIsLoading(false);
    }
  };

  if (!open) return null;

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
              Provision Employee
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
              <Label htmlFor="firstName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                First Name
              </Label>
              <Input
                id="firstName"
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
              <Label htmlFor="lastName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Last Name
              </Label>
              <Input
                id="lastName"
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
              <Label htmlFor="emailPrefix" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Email Prefix
              </Label>
              <div className="flex items-center">
                <Input
                  id="emailPrefix"
                  {...register("emailPrefix")}
                  className="rounded-r-none bg-[var(--bg-main)]"
                  placeholder="john.doe"
                />
                <span className="px-3 py-2 border border-l-0 border-[var(--border)] bg-[var(--bg-hover)] text-sm text-[var(--text-secondary)] rounded-r-lg">
                  @vigilant.com
                </span>
              </div>
              {errors.emailPrefix && (
                <p className="text-sm font-medium text-[var(--color-status-error)]">
                  {errors.emailPrefix.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="role" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Role
              </Label>
              <select
                id="role"
                {...register("role")}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tenant_scope" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Initial Tenant Scope
              </Label>
              <select
                id="tenant_scope"
                {...register("tenant_scope")}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                <option value="global">Global</option>
                <option value="cc">Credit Card (cc)</option>
                <option value="ieee">IEEE CIS (ieee)</option>
                <option value="vigilant_ecommerce">E-commerce</option>
              </select>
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
                className="flex-1 bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90"
              >
                {isLoading ? "Provisioning..." : "Provision"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
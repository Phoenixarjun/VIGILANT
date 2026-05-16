import { Button } from "@/components/ui/button";
import { Edit2 } from "lucide-react";
import type { User } from "../types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface UserTableProps {
  users: User[];
  loading: boolean;
  onEditClick: (user: User) => void;
}

export function UserTable({ users, loading, onEditClick }: UserTableProps) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-[var(--border)] bg-[var(--bg-hover)]">
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Employee ID
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Name
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Email
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Role
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Tenant Scope
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Status
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Last Login
            </th>
            <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {loading ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                Loading...
              </td>
            </tr>
          ) : users.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                No users found
              </td>
            </tr>
          ) : (
            users.map((u) => (
              <tr
                key={u.id}
                className="hover:bg-[var(--bg-hover)] transition-colors"
              >
                <td className="px-4 py-3 text-sm font-mono text-[var(--text-secondary)]">
                  {u.employeeId}
                </td>
                <td className="px-4 py-3 text-sm text-[var(--text-primary)]">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={u.avatarUrl || undefined} alt={u.firstName} />
                      <AvatarFallback>{u.firstName?.[0] || "U"}</AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{u.firstName} {u.lastName}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
                  {u.email}
                </td>
                <td className="px-4 py-3 text-sm">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                      u.role === "ADMIN"
                        ? "bg-purple-500/10 text-purple-400 ring-1 ring-purple-500/20"
                        : u.role === "MLE"
                        ? "bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20"
                        : u.role === "INVESTIGATOR"
                        ? "bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20"
                        : "bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20"
                    }`}
                  >
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                      (u.tenant_scope || "global") === "global"
                        ? "bg-slate-500/10 text-slate-400 ring-1 ring-slate-500/20"
                        : "bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20"
                    }`}
                  >
                    {u.tenant_scope || "global"}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      u.accountStatus === "ACTIVE"
                        ? "bg-green-500/10 text-green-400"
                        : "bg-rose-500/10 text-rose-400"
                    }`}
                  >
                    {u.accountStatus}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-[var(--text-tertiary)]">
                  {u.lastLoginAt
                    ? new Date(u.lastLoginAt).toLocaleDateString()
                    : "Never"}
                </td>
                <td className="px-4 py-3 text-sm text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditClick(u)}
                    className="h-8 border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Edit2 className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Edit</span>
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

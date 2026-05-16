"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/store/useAuthStore";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    // Role-based redirection to primary landing pages
    switch (user?.role) {
      case "ADMIN":
        router.push("/admin");
        break;
      case "INVESTIGATOR":
        router.push("/investigator/queue");
        break;
      case "MLE":
        router.push("/mle");
        break;
      case "OPS":
        router.push("/platform");
        break;
      default:
        // Stay on home for unknown roles
        break;
    }
  }, [isAuthenticated, user?.role, router]);

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          Welcome back, {user.firstName}
        </h1>
        <p className="text-[var(--text-secondary)] mt-1">
          Here&apos;s what&apos;s happening with your risk operations.
        </p>
      </div>
    </div>
  );
}
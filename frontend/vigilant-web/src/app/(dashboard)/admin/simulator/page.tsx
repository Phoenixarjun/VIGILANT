"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { SimulatorLayoutView } from "@/features/simulation/components/SimulatorLayoutView";
import { ShieldX } from "lucide-react";

export default function SimulatorPage() {
  const router = useRouter();
  const { user, isInitialized } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) return;
    if (!user) {
      router.push("/login");
    }
  }, [user, isInitialized, router]);

  if (!isInitialized) {
    return null;
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <ShieldX className="h-16 w-16 text-[var(--color-status-error)]" />
        <h1 className="text-2xl font-semibold text-[var(--text-primary)]">Access Denied</h1>
        <p className="text-[var(--text-secondary)]">
          You do not have permission to access the Chaos Simulator.
        </p>
      </div>
    );
  }

  return <SimulatorLayoutView />;
}
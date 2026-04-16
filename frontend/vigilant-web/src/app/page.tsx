"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/common/Navbar";
import Cookies from "js-cookie";

export default function HomePage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) {
      const token = Cookies.get("auth_token");
      if (!token) {
        router.replace("/login");
      }
    }
  }, [mounted, router]);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-[var(--bg-main)]">
        <Navbar />
      </div>
    );
  }

  const token = Cookies.get("auth_token");
  if (!token) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-main)]">
      <Navbar />
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-[var(--text-primary)]">
            VIGILANT
          </h1>
          <p className="mt-4 text-[var(--text-secondary)]">
            Risk Operations Console
          </p>
        </div>
      </main>
    </div>
  );
}
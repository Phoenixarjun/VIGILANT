"use client";

import { useState, useEffect } from "react";
import { AuditResponseDTO } from "@/types/audit";
import { fetchTransactionById } from "../api/queue.service";

export const useTransactionDetail = (id: string | undefined) => {
  const [data, setData] = useState<AuditResponseDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const loadDetail = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await fetchTransactionById(id);
        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load transaction detail");
      } finally {
        setLoading(false);
      }
    };

    loadDetail();
  }, [id]);

  return { data, loading, error };
};

"use client";

import { useState, useEffect, useCallback } from "react";
import { AuditResponseDTO } from "@/types/audit";
import { fetchTransactionById } from "../api/queue.service";

export const useTransactionDetail = (id: string | undefined) => {
  const [data, setData] = useState<AuditResponseDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async (showLoading = true) => {
    if (!id) return;
    
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const result = await fetchTransactionById(id);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transaction detail");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  return { 
    data, 
    loading, 
    error,
    refetch: () => loadDetail(false) 
  };
};

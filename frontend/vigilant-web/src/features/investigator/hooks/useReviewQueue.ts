"use client";

import { useState, useEffect, useCallback } from "react";
import { AuditResponseDTO, PaginatedResult } from "@/types/audit";
import { fetchReviewQueue } from "../api/queue.service";

export const useReviewQueue = (initialPage = 0, initialSize = 10) => {
  const [data, setData] = useState<PaginatedResult<AuditResponseDTO> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(initialPage);
  const [size, setSize] = useState(initialSize);

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await fetchReviewQueue(page, size);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load review queue");
    } finally {
      setLoading(false);
    }
  }, [page, size]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  return {
    data,
    loading,
    error,
    page,
    setPage,
    size,
    setSize,
    refresh: loadQueue
  };
};

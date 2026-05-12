"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchInvestigatorStats, InvestigatorStats } from "../api/stats.service";

export const useInvestigatorStats = () => {
  const [data, setData] = useState<InvestigatorStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const stats = await fetchInvestigatorStats();
      setData(stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    
    // Optional: Set up polling for real-time dashboard updates
    const interval = setInterval(loadStats, 30000); // 30 seconds
    return () => clearInterval(interval);
  }, [loadStats]);

  return { data, loading, error, refresh: loadStats };
};

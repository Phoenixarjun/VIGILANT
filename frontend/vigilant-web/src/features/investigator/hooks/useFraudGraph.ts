import { useState, useEffect } from "react";
import { fetchUserGraph, GraphData } from "../api/graph.service";

export const useFraudGraph = (userId: string | undefined) => {
  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    const loadGraph = async () => {
      try {
        setLoading(true);
        const graphData = await fetchUserGraph(userId);
        setData(graphData);
        setError(null);
      } catch (err: any) {
        console.error("Fraud Graph Error:", err);
        setError(err.message || "Failed to load fraud ring visualization");
      } finally {
        setLoading(false);
      }
    };

    loadGraph();
  }, [userId]);

  return { data, loading, error };
};

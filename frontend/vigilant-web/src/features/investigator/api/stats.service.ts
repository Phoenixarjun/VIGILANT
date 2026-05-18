import { api } from "@/lib/api";

export interface InvestigatorStats {
  pendingReviews: number;
  blocksToday: number;
}

export const fetchInvestigatorStats = async (): Promise<InvestigatorStats> => {
  const response = await api.get<InvestigatorStats>("/api/v1/audits/stats");
  return response.data;
};

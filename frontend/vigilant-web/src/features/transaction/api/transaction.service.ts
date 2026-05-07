import { api } from "@/lib/api";
import type { RiskResponse, TenantId } from "../types";

export const transactionService = {
  submitTransaction: async (
    tenantId: TenantId,
    payload: Record<string, string>,
  ): Promise<RiskResponse> => {
    const response = await api.post<RiskResponse>(
      "/api/v1/transactions",
      payload,
      {
        headers: { "X-Tenant-Id": tenantId },
      },
    );
    return response.data;
  },
};

import { api } from "@/lib/api";
import { AuditResponseDTO, PaginatedResult } from "@/types/audit";

export const fetchReviewQueue = async (page: number, size: number): Promise<PaginatedResult<AuditResponseDTO>> => {
  const response = await api.get<PaginatedResult<AuditResponseDTO>>(`/api/v1/audits/queue`, {
    params: { page, size }
  });
  return response.data;
};

export const fetchTransactionById = async (id: string): Promise<AuditResponseDTO> => {
  const response = await api.get<AuditResponseDTO>(`/api/v1/audits/${id}`);
  return response.data;
};

export interface AuditResponseDTO {
  transactionId: string;
  userId: string | null;
  decision: "ALLOW" | "REVIEW" | "BLOCK";
  riskScore: number;
  fullPayload: string;
  createdAt: string;
}

export interface PaginatedResult<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

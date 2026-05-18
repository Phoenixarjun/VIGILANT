package com.vigilant.audit_service.service;

import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.controller.dto.InvestigatorStatsDTO;
import com.vigilant.audit_service.controller.dto.PaginatedResult;
import com.vigilant.audit_service.domain.model.AuditRecord;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AuditSearchService {
    
    void indexAuditRecord(AuditRecord record);

    PaginatedResult<AuditResponseDTO> search(AuditSearchCriteria criteria, int page, int size);

    PaginatedResult<AuditResponseDTO> getReviewQueue(int page, int size);

    Optional<AuditResponseDTO> getAuditByTransactionId(String transactionId);

    InvestigatorStatsDTO getInvestigatorStats();

    @lombok.Data
    @lombok.Builder
    @lombok.NoArgsConstructor
    @lombok.AllArgsConstructor
    class AuditSearchCriteria {
        private String transactionId;
        private String userId;
        private List<String> decisions;
        private Integer minRiskScore;
        private Integer maxRiskScore;
        private Instant fromDate;
        private Instant toDate;
    }
}

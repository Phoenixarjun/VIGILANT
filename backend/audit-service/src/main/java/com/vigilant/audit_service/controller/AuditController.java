package com.vigilant.audit_service.controller;

import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.controller.dto.FeedbackRequestDTO;
import com.vigilant.audit_service.controller.dto.InvestigatorStatsDTO;
import com.vigilant.audit_service.controller.dto.PaginatedResult;
import com.vigilant.audit_service.service.AuditSearchService;
import com.vigilant.audit_service.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/audits")
@RequiredArgsConstructor
public class AuditController {

    private final AuditService auditService;
    private final AuditSearchService searchService;

    @GetMapping("/queue")
    public ResponseEntity<PaginatedResult<AuditResponseDTO>> getReviewQueue(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        
        return ResponseEntity.ok(searchService.getReviewQueue(page, size));
    }

    @GetMapping("/stats")
    public ResponseEntity<InvestigatorStatsDTO> getStats() {
        return ResponseEntity.ok(searchService.getInvestigatorStats());
    }

    @GetMapping("/{id}")
    public ResponseEntity<AuditResponseDTO> getAuditById(@PathVariable String id) {
        return searchService.getAuditByTransactionId(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/sync")
    public ResponseEntity<String> syncElasticsearch() {
        auditService.syncElasticsearch();
        return ResponseEntity.ok("Synchronization started in background. Check logs for progress.");
    }

    @PostMapping("/{transactionId}/feedback")
    public ResponseEntity<Void> submitFeedback(
            @PathVariable String transactionId,
            @RequestBody FeedbackRequestDTO feedback) {
        
        auditService.submitFeedback(transactionId, feedback);
        return ResponseEntity.accepted().build();
    }
}
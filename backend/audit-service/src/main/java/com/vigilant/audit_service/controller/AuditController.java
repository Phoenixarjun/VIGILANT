package com.vigilant.audit_service.controller;

import com.vigilant.audit_service.controller.dto.AuditResponseDTO;
import com.vigilant.audit_service.domain.model.AuditRecord;
import com.vigilant.audit_service.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Optional;

@RestController
@RequestMapping("/api/v1/audits")
@RequiredArgsConstructor
public class AuditController {

    private final AuditService auditService;

    @GetMapping("/{transactionId}")
    public ResponseEntity<AuditResponseDTO> getAuditByTransactionId(
            @PathVariable String transactionId) {
        Optional<AuditRecord> audit = auditService.getAuditByTransactionId(transactionId);
        
        return audit.map(a -> ResponseEntity.ok(toResponse(a)))
                .orElse(ResponseEntity.notFound().build());
    }

    private AuditResponseDTO toResponse(AuditRecord audit) {
        return new AuditResponseDTO(
                audit.getId(),
                audit.getTransactionId(),
                audit.getDecision(),
                audit.getRiskScore(),
                audit.getCreatedAt()
        );
    }
}
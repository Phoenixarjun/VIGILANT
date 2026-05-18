package com.vigilant.audit_service.domain.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "audit_records", indexes = {
    @Index(name = "idx_audit_transaction_id", columnList = "transactionId"),
    @Index(name = "idx_audit_created_at", columnList = "createdAt")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditRecord {

    @Id
    @Column(columnDefinition = "UUID")
    private UUID id;

    @Column(name = "transaction_id", nullable = false, unique = true, length = 100)
    private String transactionId;

    @Column(name = "user_id", length = 100)
    private String userId;

    @Column(nullable = false, length = 20)
    private String decision;

    @Column(name = "risk_score", nullable = false)
    private Integer riskScore;

    @Column(name = "full_payload", columnDefinition = "TEXT")
    @JdbcTypeCode(SqlTypes.JSON)
    private String fullPayload;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "resolution_status", length = 20)
    private String resolutionStatus;

    @Column(name = "investigator_id", length = 100)
    private String investigatorId;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @PrePersist
    protected void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        updatedAt = Instant.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}
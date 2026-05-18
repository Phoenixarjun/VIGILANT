package com.vigilant.feedback_service.domain.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "training_dataset", indexes = {
    @Index(name = "idx_training_transaction_id", columnList = "transaction_id")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TrainingDataset {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "transaction_id", nullable = false, length = 100)
    private String transactionId;

    @Column(name = "human_label", nullable = false, length = 20)
    private String humanLabel;

    @Column(name = "features", columnDefinition = "JSONB")
    @JdbcTypeCode(SqlTypes.JSON)
    private String features;

    @Column(name = "investigator_id", length = 100)
    private String investigatorId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }
}

package com.vigilant.audit_service.domain.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.elasticsearch.annotations.Document;
import org.springframework.data.elasticsearch.annotations.Field;
import org.springframework.data.elasticsearch.annotations.FieldType;

import java.time.Instant;
import java.util.Map;

@Document(indexName = "audit_records", createIndex = false)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditDocument {

    @Id
    @Field(type = FieldType.Keyword)
    private String id;

    @Field(type = FieldType.Keyword)
    private String transactionId;

    @Field(type = FieldType.Keyword)
    private String userId;

    @Field(type = FieldType.Keyword)
    private String decision;

    @Field(type = FieldType.Integer)
    private Integer riskScore;

    @Field(type = FieldType.Object)
    private Map<String, Object> payload;

    @Field(type = FieldType.Date)
    private Instant createdAt;

    @Field(type = FieldType.Keyword)
    private String resolutionStatus;

    @Field(type = FieldType.Keyword)
    private String investigatorId;

    @Field(type = FieldType.Date)
    private Instant resolvedAt;

    @Field(type = FieldType.Date)
    private Instant updatedAt;
}

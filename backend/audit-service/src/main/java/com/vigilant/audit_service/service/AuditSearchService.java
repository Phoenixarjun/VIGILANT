package com.vigilant.audit_service.service;

import com.vigilant.audit_service.domain.model.AuditRecord;

public interface AuditSearchService {
    /**
     * Index an audit record into the search engine.
     * Implementations should handle failures gracefully to avoid breaking primary workflows.
     *
     * @param record The audit record to index
     */
    void indexAuditRecord(AuditRecord record);
}

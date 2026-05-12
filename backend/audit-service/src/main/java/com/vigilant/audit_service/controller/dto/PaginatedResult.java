package com.vigilant.audit_service.controller.dto;

import java.util.List;

public record PaginatedResult<T>(
        List<T> content,
        long totalElements,
        int totalPages,
        int page,
        int size
) {}

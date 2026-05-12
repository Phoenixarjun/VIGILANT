package com.vigilant.audit_service.controller.dto;

public record InvestigatorStatsDTO(
        long pendingReviews,
        long blocksToday
) {}

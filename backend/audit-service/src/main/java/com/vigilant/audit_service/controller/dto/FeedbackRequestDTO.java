package com.vigilant.audit_service.controller.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FeedbackRequestDTO {
    private String status; // CONFIRM_FRAUD | MARK_SAFE
    private String investigatorId;
}

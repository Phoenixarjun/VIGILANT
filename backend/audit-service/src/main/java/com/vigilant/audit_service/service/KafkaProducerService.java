package com.vigilant.audit_service.service;

import com.vigilant.audit_service.domain.model.FeedbackEvent;

public interface KafkaProducerService {
    void publishFeedback(FeedbackEvent event);
}

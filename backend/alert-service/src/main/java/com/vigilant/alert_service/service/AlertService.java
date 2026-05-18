package com.vigilant.alert_service.service;

import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.domain.model.AlertStatus;
import java.util.List;
import java.util.UUID;

public interface AlertService {
    
    AlertResponseDTO createAlert(AlertRequestDTO request);
    
    List<AlertResponseDTO> getPendingAlertsByTenant(String tenantId);
    
    AlertResponseDTO lockAlert(UUID alertId, String investigatorId);
    
    AlertResponseDTO resolveAlert(UUID alertId, String investigatorId, AlertStatus resolution);
}

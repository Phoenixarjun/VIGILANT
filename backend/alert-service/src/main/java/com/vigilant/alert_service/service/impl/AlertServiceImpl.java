package com.vigilant.alert_service.service.impl;

import com.vigilant.alert_service.controller.dto.AlertRequestDTO;
import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.domain.model.Alert;
import com.vigilant.alert_service.domain.model.AlertStatus;
import com.vigilant.alert_service.domain.repository.AlertRepository;
import com.vigilant.alert_service.exception.AlertConcurrencyException;
import com.vigilant.alert_service.exception.AlertNotFoundException;
import com.vigilant.alert_service.exception.UnauthorizedAlertAccessException;
import com.vigilant.alert_service.service.AlertService;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class AlertServiceImpl implements AlertService {

    private final AlertRepository alertRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public AlertServiceImpl(AlertRepository alertRepository, SimpMessagingTemplate messagingTemplate) {
        this.alertRepository = alertRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    @Transactional
    public AlertResponseDTO createAlert(AlertRequestDTO request) {
        Alert alert = Alert.builder()
                .transactionId(request.transactionId())
                .tenantId(request.tenantId())
                .riskScore(request.riskScore())
                .status(AlertStatus.OPEN)
                .rawContext(request.rawContext())
                .build();

        Alert savedAlert = alertRepository.save(alert);
        AlertResponseDTO responseDTO = toDTO(savedAlert);

        messagingTemplate.convertAndSend("/topic/alerts/" + savedAlert.getTenantId(), responseDTO);

        return responseDTO;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlertResponseDTO> getPendingAlertsByTenant(String tenantId) {
        return alertRepository.findByTenantIdAndStatus(tenantId, AlertStatus.OPEN).stream()
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public AlertResponseDTO lockAlert(UUID alertId, String investigatorId) {
        Alert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new AlertNotFoundException("Alert not found with ID: " + alertId));

        if (alert.getStatus() != AlertStatus.OPEN) {
            throw new AlertConcurrencyException("Alert is not in OPEN status, cannot lock. Current status: " + alert.getStatus());
        }

        alert.setStatus(AlertStatus.LOCKED);
        alert.setAssignedInvestigatorId(investigatorId);
        
        Alert savedAlert = alertRepository.save(alert);
        return toDTO(savedAlert);
    }

    @Override
    @Transactional
    public AlertResponseDTO resolveAlert(UUID alertId, String investigatorId, AlertStatus resolution) {
        Alert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new AlertNotFoundException("Alert not found with ID: " + alertId));

        if (!investigatorId.equals(alert.getAssignedInvestigatorId())) {
            throw new UnauthorizedAlertAccessException("Investigator " + investigatorId + " is not authorized to resolve this alert.");
        }
        
        if (alert.getStatus() != AlertStatus.LOCKED) {
            throw new AlertConcurrencyException("Alert must be locked before resolving.");
        }

        alert.setStatus(resolution);
        Alert savedAlert = alertRepository.save(alert);
        return toDTO(savedAlert);
    }

    private AlertResponseDTO toDTO(Alert alert) {
        return new AlertResponseDTO(
                alert.getId(),
                alert.getTransactionId(),
                alert.getTenantId(),
                alert.getRiskScore(),
                alert.getStatus(),
                alert.getAssignedInvestigatorId(),
                alert.getRawContext(),
                alert.getCreatedAt(),
                alert.getUpdatedAt()
        );
    }
}

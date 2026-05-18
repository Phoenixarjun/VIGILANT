package com.vigilant.alert_service.controller;

import com.vigilant.alert_service.controller.dto.AlertResponseDTO;
import com.vigilant.alert_service.controller.dto.AlertStatusUpdateDTO;
import com.vigilant.alert_service.service.AlertService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/alerts")
public class AlertController {

    private final AlertService alertService;

    public AlertController(AlertService alertService) {
        this.alertService = alertService;
    }

    @GetMapping("/{tenantId}/pending")
    public ResponseEntity<List<AlertResponseDTO>> getPendingAlertsByTenant(@PathVariable String tenantId) {
        return ResponseEntity.ok(alertService.getPendingAlertsByTenant(tenantId));
    }

    @PostMapping("/{alertId}/lock")
    public ResponseEntity<AlertResponseDTO> lockAlert(
            @PathVariable UUID alertId,
            @RequestHeader("X-Investigator-Id") String investigatorId) {
        return ResponseEntity.ok(alertService.lockAlert(alertId, investigatorId));
    }

    @PostMapping("/{alertId}/resolve")
    public ResponseEntity<AlertResponseDTO> resolveAlert(
            @PathVariable UUID alertId,
            @RequestHeader("X-Investigator-Id") String investigatorId,
            @Valid @RequestBody AlertStatusUpdateDTO request) {
        return ResponseEntity.ok(alertService.resolveAlert(alertId, investigatorId, request.resolution()));
    }
}

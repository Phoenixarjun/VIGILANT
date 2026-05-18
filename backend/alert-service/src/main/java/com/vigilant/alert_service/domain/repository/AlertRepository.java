package com.vigilant.alert_service.domain.repository;

import com.vigilant.alert_service.domain.model.Alert;
import com.vigilant.alert_service.domain.model.AlertStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AlertRepository extends JpaRepository<Alert, UUID> {
    List<Alert> findByTenantIdAndStatus(String tenantId, AlertStatus status);
}

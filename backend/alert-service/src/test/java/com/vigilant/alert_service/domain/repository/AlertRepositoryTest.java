package com.vigilant.alert_service.domain.repository;

import com.vigilant.alert_service.domain.model.Alert;
import com.vigilant.alert_service.domain.model.AlertStatus;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class AlertRepositoryTest {

    @Autowired
    private AlertRepository alertRepository;

    @Test
    void testSaveAndFindById() {
        Alert alert = Alert.builder()
                .transactionId("TX-100")
                .tenantId("tenant-A")
                .riskScore(95)
                .status(AlertStatus.OPEN)
                .rawContext("{}")
                .build();

        Alert saved = alertRepository.save(alert);
        assertNotNull(saved.getId());
        assertNotNull(saved.getCreatedAt());
        assertNotNull(saved.getUpdatedAt());

        Optional<Alert> found = alertRepository.findById(saved.getId());
        assertTrue(found.isPresent());
        assertEquals("TX-100", found.get().getTransactionId());
        assertEquals("tenant-A", found.get().getTenantId());
    }

    @Test
    void testFindByTenantIdAndStatus() {
        Alert alert1 = Alert.builder()
                .transactionId("TX-101")
                .tenantId("tenant-A")
                .riskScore(80)
                .status(AlertStatus.OPEN)
                .rawContext("{}")
                .build();

        Alert alert2 = Alert.builder()
                .transactionId("TX-102")
                .tenantId("tenant-A")
                .riskScore(50)
                .status(AlertStatus.LOCKED)
                .rawContext("{}")
                .build();

        Alert alert3 = Alert.builder()
                .transactionId("TX-103")
                .tenantId("tenant-B")
                .riskScore(90)
                .status(AlertStatus.OPEN)
                .rawContext("{}")
                .build();

        alertRepository.saveAll(List.of(alert1, alert2, alert3));

        List<Alert> openAlertsA = alertRepository.findByTenantIdAndStatus("tenant-A", AlertStatus.OPEN);
        assertEquals(1, openAlertsA.size());
        assertEquals("TX-101", openAlertsA.get(0).getTransactionId());

        List<Alert> lockedAlertsA = alertRepository.findByTenantIdAndStatus("tenant-A", AlertStatus.LOCKED);
        assertEquals(1, lockedAlertsA.size());

        List<Alert> openAlertsB = alertRepository.findByTenantIdAndStatus("tenant-B", AlertStatus.OPEN);
        assertEquals(1, openAlertsB.size());
    }
}

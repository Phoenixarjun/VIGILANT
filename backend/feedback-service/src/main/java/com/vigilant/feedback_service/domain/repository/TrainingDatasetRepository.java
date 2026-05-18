package com.vigilant.feedback_service.domain.repository;

import com.vigilant.feedback_service.domain.model.TrainingDataset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface TrainingDatasetRepository extends JpaRepository<TrainingDataset, UUID> {
}

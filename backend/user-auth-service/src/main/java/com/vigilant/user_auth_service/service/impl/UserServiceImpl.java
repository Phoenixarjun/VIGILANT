package com.vigilant.user_auth_service.service.impl;

import com.vigilant.user_auth_service.controller.dto.CreateUserRequest;
import com.vigilant.user_auth_service.controller.dto.UserResponse;
import com.vigilant.user_auth_service.controller.dto.AdminUpdateUserRequest;
import com.vigilant.user_auth_service.controller.dto.UpdateMeRequest;
import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import com.vigilant.user_auth_service.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private static final String DEFAULT_PASSWORD = "Welcome@123";
    private static final String COMPANY_DOMAIN = "@vigilant.com";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public User getUserById(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }

    @Override
    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
        String fullEmail = request.emailPrefix().trim().toLowerCase() + COMPANY_DOMAIN;

        if (userRepository.existsByEmail(fullEmail)) {
            throw new IllegalArgumentException("User with email " + fullEmail + " already exists");
        }

        String employeeId = generateEmployeeId();

        // Ensure global scope for ADMIN/OPS
        String tenantScope = request.tenantScope();
        if (tenantScope == null || request.role() == com.vigilant.user_auth_service.domain.model.Role.ADMIN || request.role() == com.vigilant.user_auth_service.domain.model.Role.OPS) {
            tenantScope = "global";
        }

        User user = User.builder()
                .employeeId(employeeId)
                .firstName(request.firstName())
                .lastName(request.lastName())
                .email(fullEmail)
                .passwordHash(passwordEncoder.encode(DEFAULT_PASSWORD))
                .role(request.role())
                .tenantScope(tenantScope)
                .accountStatus(AccountStatus.ACTIVE)
                .requiresPasswordChange(Boolean.TRUE)
                .build();

        try {
            User savedUser = userRepository.save(user);
            return toResponse(savedUser);
        } catch (DataIntegrityViolationException e) {
            throw new IllegalArgumentException("User with email " + fullEmail + " already exists");
        }
    }

    @Override
    public List<UserResponse> getAllUsers() {
        return userRepository.findAll().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public void updateLastLogin(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
    }

    @Override
    @Transactional
    public void updatePassword(UUID userId, String newPassword) {
        User user = getUserById(userId);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setRequiresPasswordChange(false);
        userRepository.save(user);
    }

    @Override
    @Transactional
    public UserResponse updateUser(UUID userId, AdminUpdateUserRequest request) {
        User user = getUserById(userId);
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        
        // Ensure global scope for ADMIN/OPS
        String newTenantScope = request.tenantScope();
        if (newTenantScope == null || request.role() == com.vigilant.user_auth_service.domain.model.Role.ADMIN || request.role() == com.vigilant.user_auth_service.domain.model.Role.OPS) {
            newTenantScope = "global";
        }
        
        user.setRole(request.role());
        user.setTenantScope(newTenantScope);
        user.setAccountStatus(request.accountStatus());
        user.setAvatarUrl(request.avatarUrl());
        User savedUser = userRepository.save(user);
        return toResponse(savedUser);
    }

    @Override
    @Transactional
    public UserResponse updateMe(UUID userId, UpdateMeRequest request) {
        User user = getUserById(userId);
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setPhoneNumber(request.phoneNumber());
        user.setAvatarUrl(request.avatarUrl());
        User savedUser = userRepository.save(user);
        return toResponse(savedUser);
    }

    private String generateEmployeeId() {
        String employeeId;
        do {
            employeeId = "VIG-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        } while (userRepository.existsByEmployeeId(employeeId));
        return employeeId;
    }

    private UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmployeeId(),
                user.getFirstName(),
                user.getLastName(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getAvatarUrl(),
                user.getRole(),
                user.getTenantScope(),
                user.getAccountStatus(),
                user.getRequiresPasswordChange(),
                user.getLastLoginAt(),
                user.getCreatedAt()
        );
    }
}
package com.vigilant.user_auth_service.domain.model;

import com.vigilant.user_auth_service.controller.dto.*;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class DomainModelTest {

    @Test
    void testEnums() {
        assertEquals(4, Role.values().length);
        assertEquals(Role.ADMIN, Role.valueOf("ADMIN"));
        assertEquals(Role.INVESTIGATOR, Role.valueOf("INVESTIGATOR"));
        assertEquals(Role.MLE, Role.valueOf("MLE"));
        assertEquals(Role.OPS, Role.valueOf("OPS"));

        assertEquals(2, AccountStatus.values().length);
        assertEquals(AccountStatus.ACTIVE, AccountStatus.valueOf("ACTIVE"));
        assertEquals(AccountStatus.SUSPENDED, AccountStatus.valueOf("SUSPENDED"));
    }

    @Test
    void testUser_GettersSettersAndBuilder() {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();

        User user = User.builder()
                .id(id)
                .employeeId("VIG-1234")
                .firstName("John")
                .lastName("Doe")
                .email("john@vigilant.com")
                .phoneNumber("123456789")
                .avatarUrl("avatar.png")
                .passwordHash("hash")
                .role(Role.INVESTIGATOR)
                .tenantScope("tenant-1")
                .accountStatus(AccountStatus.ACTIVE)
                .requiresPasswordChange(true)
                .lastLoginAt(now)
                .createdAt(now)
                .updatedAt(now)
                .build();

        assertEquals(id, user.getId());
        assertEquals("VIG-1234", user.getEmployeeId());
        assertEquals("John", user.getFirstName());
        assertEquals("Doe", user.getLastName());
        assertEquals("john@vigilant.com", user.getEmail());
        assertEquals("123456789", user.getPhoneNumber());
        assertEquals("avatar.png", user.getAvatarUrl());
        assertEquals("hash", user.getPasswordHash());
        assertEquals(Role.INVESTIGATOR, user.getRole());
        assertEquals("tenant-1", user.getTenantScope());
        assertEquals(AccountStatus.ACTIVE, user.getAccountStatus());
        assertTrue(user.getRequiresPasswordChange());
        assertEquals(now, user.getLastLoginAt());
        assertEquals(now, user.getCreatedAt());
        assertEquals(now, user.getUpdatedAt());

        // Setter verification
        User next = new User();
        UUID nextId = UUID.randomUUID();
        next.setId(nextId);
        next.setEmployeeId("VIG-9999");
        next.setFirstName("Jane");
        next.setLastName("Smith");
        next.setEmail("jane@vigilant.com");
        next.setPhoneNumber("987654321");
        next.setAvatarUrl("avatar2.png");
        next.setPasswordHash("hash2");
        next.setRole(Role.ADMIN);
        next.setTenantScope("global");
        next.setAccountStatus(AccountStatus.SUSPENDED);
        next.setRequiresPasswordChange(false);
        next.setLastLoginAt(now);
        next.setCreatedAt(now);
        next.setUpdatedAt(now);

        assertEquals(nextId, next.getId());
        assertEquals("VIG-9999", next.getEmployeeId());
        assertEquals("Jane", next.getFirstName());
        assertEquals("Smith", next.getLastName());
        assertEquals("jane@vigilant.com", next.getEmail());
        assertEquals("987654321", next.getPhoneNumber());
        assertEquals("avatar2.png", next.getAvatarUrl());
        assertEquals("hash2", next.getPasswordHash());
        assertEquals(Role.ADMIN, next.getRole());
        assertEquals("global", next.getTenantScope());
        assertEquals(AccountStatus.SUSPENDED, next.getAccountStatus());
        assertFalse(next.getRequiresPasswordChange());
        assertEquals(now, next.getLastLoginAt());
        assertEquals(now, next.getCreatedAt());
        assertEquals(now, next.getUpdatedAt());
    }

    @Test
    void testUser_PrePersistAndPreUpdate() {
        User user = new User();
        assertNull(user.getId());
        assertNull(user.getCreatedAt());
        assertNull(user.getUpdatedAt());

        user.onCreate();
        assertNotNull(user.getId());
        assertNotNull(user.getCreatedAt());
        assertNotNull(user.getUpdatedAt());

        user.onUpdate();
        assertNotNull(user.getUpdatedAt());
    }

    @Test
    void testDTOs() {
        // CreateUserRequest
        CreateUserRequest create = new CreateUserRequest("John", "Doe", "john", Role.ADMIN, "global");
        assertEquals("john", create.emailPrefix());
        assertEquals("John", create.firstName());
        assertEquals("Doe", create.lastName());
        assertEquals(Role.ADMIN, create.role());
        assertEquals("global", create.tenantScope());

        // AdminUpdateUserRequest
        AdminUpdateUserRequest update = new AdminUpdateUserRequest("John", "Doe", Role.OPS, AccountStatus.ACTIVE, "global", "url");
        assertEquals("John", update.firstName());
        assertEquals("Doe", update.lastName());
        assertEquals(Role.OPS, update.role());
        assertEquals("global", update.tenantScope());
        assertEquals(AccountStatus.ACTIVE, update.accountStatus());
        assertEquals("url", update.avatarUrl());

        // ChangePasswordRequest
        ChangePasswordRequest change = new ChangePasswordRequest("newPassword");
        assertEquals("newPassword", change.newPassword());

        // LoginRequest
        LoginRequest login = new LoginRequest("email", "pass");
        assertEquals("email", login.email());
        assertEquals("pass", login.password());

        // LoginResponse
        LoginResponse loginRes = new LoginResponse("tok");
        assertEquals("tok", loginRes.token());

        // UpdateMeRequest
        UpdateMeRequest updateMe = new UpdateMeRequest("John", "Doe", "123", "url");
        assertEquals("John", updateMe.firstName());
        assertEquals("Doe", updateMe.lastName());
        assertEquals("123", updateMe.phoneNumber());
        assertEquals("url", updateMe.avatarUrl());

        // UpdatePasswordRequest
        UpdatePasswordRequest updatePass = new UpdatePasswordRequest("newPass");
        assertEquals("newPass", updatePass.newPassword());

        // UserResponse
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        UserResponse response = new UserResponse(id, "VIG-1", "J", "D", "e", "p", "a", Role.ADMIN, "g", AccountStatus.ACTIVE, true, now, now);
        assertEquals(id, response.id());
        assertEquals("VIG-1", response.employeeId());
        assertEquals("J", response.firstName());
        assertEquals("D", response.lastName());
        assertEquals("e", response.email());
        assertEquals("p", response.phoneNumber());
        assertEquals("a", response.avatarUrl());
        assertEquals(Role.ADMIN, response.role());
        assertEquals("g", response.tenantScope());
        assertEquals(AccountStatus.ACTIVE, response.accountStatus());
        assertTrue(response.requiresPasswordChange());
        assertEquals(now, response.lastLoginAt());
        assertEquals(now, response.createdAt());
    }
}

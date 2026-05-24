package com.vigilant.user_auth_service.service.impl;

import com.vigilant.user_auth_service.controller.dto.AdminUpdateUserRequest;
import com.vigilant.user_auth_service.controller.dto.CreateUserRequest;
import com.vigilant.user_auth_service.controller.dto.UpdateMeRequest;
import com.vigilant.user_auth_service.controller.dto.UserResponse;
import com.vigilant.user_auth_service.domain.model.AccountStatus;
import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;
import com.vigilant.user_auth_service.domain.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private UserServiceImpl userService;

    @Test
    void getUserById_UserNotFound_ThrowsException() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () -> userService.getUserById(userId));
    }

    @Test
    void getUserById_UserExists_ReturnsUser() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).build();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        User result = userService.getUserById(userId);
        assertNotNull(result);
        assertEquals(userId, result.getId());
    }

    @Test
    void createUser_EmailAlreadyExists_ThrowsException() {
        CreateUserRequest request = new CreateUserRequest("John", "Doe", "john", Role.INVESTIGATOR, "tenant-1");
        when(userRepository.existsByEmail("john@vigilant.com")).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> userService.createUser(request));
    }

    @Test
    void createUser_SuccessfulCreation_ForcesGlobalScopeForAdminAndOps() {
        CreateUserRequest request = new CreateUserRequest("John", "Doe", "john", Role.ADMIN, "tenant-1");
        when(userRepository.existsByEmail("john@vigilant.com")).thenReturn(false);
        // Cover loop in generateEmployeeId
        when(userRepository.existsByEmployeeId(anyString())).thenReturn(true).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("hashedPass");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(UUID.randomUUID());
            user.setCreatedAt(Instant.now());
            return user;
        });

        UserResponse response = userService.createUser(request);

        assertNotNull(response);
        assertEquals("global", response.tenantScope());
        assertEquals("john@vigilant.com", response.email());
        verify(userRepository, times(2)).existsByEmployeeId(anyString());
    }

    @Test
    void createUser_DBConflictOnSave_ThrowsException() {
        CreateUserRequest request = new CreateUserRequest("John", "Doe", "john", Role.INVESTIGATOR, "tenant-1");
        when(userRepository.existsByEmail("john@vigilant.com")).thenReturn(false);
        when(userRepository.existsByEmployeeId(anyString())).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("hashedPass");
        when(userRepository.save(any(User.class))).thenThrow(new DataIntegrityViolationException("conflict"));

        assertThrows(IllegalArgumentException.class, () -> userService.createUser(request));
    }

    @Test
    void getAllUsers_ReturnsList() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).email("john@vigilant.com").build();
        when(userRepository.findAll()).thenReturn(List.of(user));

        List<UserResponse> list = userService.getAllUsers();
        assertEquals(1, list.size());
        assertEquals("john@vigilant.com", list.getFirst().email());
    }

    @Test
    void updateLastLogin_Successful() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).build();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        userService.updateLastLogin(userId);

        assertNotNull(user.getLastLoginAt());
        verify(userRepository).save(user);
    }

    @Test
    void updateLastLogin_UserNotFound_ThrowsException() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () -> userService.updateLastLogin(userId));
    }

    @Test
    void updatePassword_Successful() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).requiresPasswordChange(true).build();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("newPassword")).thenReturn("newHash");

        userService.updatePassword(userId, "newPassword");

        assertEquals("newHash", user.getPasswordHash());
        assertFalse(user.getRequiresPasswordChange());
        verify(userRepository).save(user);
    }

    @Test
    void updateUser_Successful_ForcesGlobalScopeForAdminAndOps() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).build();
        AdminUpdateUserRequest request = new AdminUpdateUserRequest("Jane", "Smith", Role.OPS, AccountStatus.ACTIVE, "tenant-1", "url");

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserResponse response = userService.updateUser(userId, request);

        assertNotNull(response);
        assertEquals("Jane", response.firstName());
        assertEquals("Smith", response.lastName());
        assertEquals("global", response.tenantScope());
        assertEquals(Role.OPS, response.role());
    }

    @Test
    void updateMe_Successful() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).build();
        UpdateMeRequest request = new UpdateMeRequest("Jane", "Smith", "987", "url");

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserResponse response = userService.updateMe(userId, request);

        assertNotNull(response);
        assertEquals("Jane", response.firstName());
        assertEquals("Smith", response.lastName());
        assertEquals("987", response.phoneNumber());
        assertEquals("url", response.avatarUrl());
    }
}

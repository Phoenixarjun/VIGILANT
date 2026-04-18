package com.vigilant.user_auth_service.service;

import com.vigilant.user_auth_service.controller.dto.CreateUserRequest;
import com.vigilant.user_auth_service.controller.dto.UserResponse;
import com.vigilant.user_auth_service.controller.dto.AdminUpdateUserRequest;
import com.vigilant.user_auth_service.controller.dto.UpdateMeRequest;
import com.vigilant.user_auth_service.domain.model.User;
import java.util.List;
import java.util.UUID;

public interface UserService {
    User getUserById(UUID userId);
    UserResponse createUser(CreateUserRequest request);
    List<UserResponse> getAllUsers();
    void updateLastLogin(UUID userId);
    void updatePassword(UUID userId, String newPassword);
    UserResponse updateUser(UUID userId, AdminUpdateUserRequest request);
    UserResponse updateMe(UUID userId, UpdateMeRequest request);
}
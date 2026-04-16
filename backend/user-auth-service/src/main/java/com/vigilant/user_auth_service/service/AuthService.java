package com.vigilant.user_auth_service.service;

import com.vigilant.user_auth_service.domain.model.Role;
import com.vigilant.user_auth_service.domain.model.User;

public interface AuthService {
    String login(String email, String password);
    User register(String email, String password, Role role);
}
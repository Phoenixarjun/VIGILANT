package com.vigilant.user_auth_service.service;

import com.vigilant.user_auth_service.domain.model.User;

public interface TokenProvider {
    String generateToken(User user);
}